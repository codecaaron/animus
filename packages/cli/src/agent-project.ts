import {
  createEngineApi,
  isEngineTransformExtension,
} from '@animus-ui/extract/pipeline';
import { engineApi, engineFactory } from '@animus-ui/extract/session';
import { readFileSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';

import {
  createCliSession,
  EnvironmentFailure,
  ExtractionFailure,
  runPreflight,
  UsageFailure,
} from './build';
import { checkReport } from './check';
import { describeSystem, groupRegistry } from './describe';

import type { CheckAnalysis, CheckedSource, CheckReport } from './check';
import type { ResolvedCliConfig } from './config';
import type { AnimusDescription } from './describe';
import type {
  AnalyzeProjectInputs,
  EngineApi,
  ExtractorEngine,
  SystemConfig,
} from '@animus-ui/extract/pipeline';
import type {
  ExtractionSession,
  SessionLogger,
} from '@animus-ui/extract/session';

export interface CheckInput {
  path: string;
  source?: string;
}

interface LoadedState {
  inputs: AnalyzeProjectInputs;
  system: SystemConfig;
  description: AnimusDescription;
  stamps: Map<string, number>;
}

const posixPath = (path: string): string => path.split(sep).join('/');

function modifiedAt(path: string): number {
  try {
    return statSync(path).mtimeMs;
  } catch {
    return -1;
  }
}

export class AgentProject {
  private session: ExtractionSession | null = null;
  private state: LoadedState | null = null;
  private captured: AnalyzeProjectInputs | null = null;
  private checkEngine: ExtractorEngine | null = null;
  private readonly checker: EngineApi;

  constructor(
    readonly config: ResolvedCliConfig,
    private readonly logger: SessionLogger
  ) {
    this.checker = createEngineApi({
      label: 'animus check',
      loadNativeEngine: engineFactory,
      store: {
        getEngine: () => this.checkEngine,
        setEngine: (engine) => {
          this.checkEngine = engine;
        },
        getSentSources: () => null,
        setSentSources: () => {},
        getDriftWarned: () => true,
        setDriftWarned: () => {},
      },
    })();
  }

  get root(): string {
    return this.config.root;
  }

  async load(): Promise<void> {
    if (this.session === null) {
      await runPreflight(this.config);
      const run: ResolvedCliConfig = {
        ...this.config,
        options: {
          ...this.config.options,
          mode: 'development',
          propOrderFile: false,
          verbose: false,
        },
      };
      const session = createCliSession(
        run,
        {
          logger: this.logger,
          engine: () => this.capturingEngine(session),
        },
        (line) => this.logger.info(line)
      );
      session.persistArtifacts = false;
      session.hostSubstitutesAssets = true;
      session.development = true;
      this.session = session;
    }
    const session = this.session;
    this.captured = null;
    try {
      await session.runFullPipeline();
    } catch (error) {
      throw new ExtractionFailure(String(error));
    }
    const publication = session.publication;
    const inputs = this.captured;
    if (publication === null || inputs === null) {
      throw new EnvironmentFailure('The analysis published no result');
    }
    const analysed = JSON.parse(
      engineApi(session.key).fullManifestJson?.() ?? publication.manifestJson
    ) as CheckAnalysis;
    const stamps = new Map<string, number>();
    for (const path of [
      ...session.heldSources.keys(),
      ...session.systemDependencyPaths,
    ]) {
      const absolute = resolve(this.root, path);
      stamps.set(absolute, modifiedAt(absolute));
    }
    this.state = {
      inputs,
      system: publication.system,
      description: describeSystem(
        this.root,
        posixPath(this.config.options.system),
        publication.system,
        analysed
      ),
      stamps,
    };
  }

  private capturingEngine(session: ExtractionSession): EngineApi {
    const api = engineApi(session.key);
    return {
      ...api,
      analyzeProject: (inputs, probeEvidence) => {
        this.captured = inputs;
        return api.analyzeProject(inputs, probeEvidence);
      },
    };
  }

  isStale(): boolean {
    if (this.state === null) return true;
    for (const [path, stamp] of this.state.stamps) {
      if (modifiedAt(path) !== stamp) return true;
    }
    return false;
  }

  private async current(reload: boolean): Promise<LoadedState> {
    if (reload || this.isStale()) await this.load();
    return this.state!;
  }

  async describe(reload = false): Promise<AnimusDescription> {
    return (await this.current(reload)).description;
  }

  async check(entries: readonly CheckInput[]): Promise<CheckReport> {
    const state = await this.current(false);
    const sources: CheckedSource[] = entries.map(({ path, source }) => {
      const absolute = isAbsolute(path) ? path : resolve(this.root, path);
      if (!isEngineTransformExtension(absolute)) {
        throw new UsageFailure(
          `${path}: check reads .ts, .tsx, .js, .jsx and .mjs sources`
        );
      }
      let text = source;
      if (text === undefined) {
        try {
          text = readFileSync(absolute, 'utf8');
        } catch (error) {
          throw new UsageFailure(`${path} could not be read: ${String(error)}`);
        }
      }
      return { file: posixPath(relative(this.root, absolute)), source: text };
    });
    const named = new Map(sources.map((entry) => [entry.file, entry]));
    const corpus = (
      JSON.parse(state.inputs.filesJson) as Array<{
        path: string;
        source: string;
        hash?: string;
      }>
    ).filter((entry) => !named.has(entry.path));
    let manifestJson: string;
    try {
      manifestJson = this.checker.analyzeProject({
        ...state.inputs,
        filesJson: JSON.stringify([
          ...corpus,
          ...sources.map(({ file, source }) => ({ path: file, source })),
        ]),
        devMode: true,
      });
    } catch (error) {
      throw new ExtractionFailure(String(error));
    }
    const analysis = JSON.parse(
      this.checker.fullManifestJson?.() ?? manifestJson
    ) as CheckAnalysis;
    this.checkEngine = null;
    return checkReport(
      this.root,
      sources,
      analysis,
      groupRegistry(state.system),
      {
        strict: this.config.options.strict,
        levels: this.config.options.diagnostics,
      }
    );
  }

  close(): void {
    this.checkEngine = null;
    this.session?.close();
    this.session = null;
    this.state = null;
  }
}
