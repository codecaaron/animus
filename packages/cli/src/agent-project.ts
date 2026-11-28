import { isEngineTransformExtension } from '@animus-ui/extract/pipeline';
import { engineApi } from '@animus-ui/extract/session';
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

import type { CheckedSource, CheckReport } from './check';
import type { ResolvedCliConfig } from './config';
import type { AnimusDescription } from './describe';
import type {
  FullProjectManifest,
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

  constructor(
    readonly config: ResolvedCliConfig,
    private readonly logger: SessionLogger
  ) {}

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
      const session = createCliSession(run, { logger: this.logger }, (line) =>
        this.logger.info(line)
      );
      session.persistArtifacts = false;
      session.hostSubstitutesAssets = true;
      session.development = true;
      this.session = session;
    }
    const session = this.session;
    try {
      await session.runFullPipeline();
    } catch (error) {
      throw new ExtractionFailure(String(error));
    }
    const publication = session.publication;
    if (publication === null || session.analysisInputs === null) {
      throw new EnvironmentFailure('The analysis published no result');
    }
    const analysed = JSON.parse(
      engineApi(session.key).fullManifestJson?.() ?? publication.manifestJson
    ) as FullProjectManifest;
    const stamps = new Map<string, number>();
    for (const path of [
      ...session.heldSources.keys(),
      ...session.systemDependencyPaths,
    ]) {
      const absolute = resolve(this.root, path);
      stamps.set(absolute, modifiedAt(absolute));
    }
    this.state = {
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
    let analysis: FullProjectManifest;
    try {
      analysis = this.session!.analyzeWith(
        sources.map(({ file, source }) => ({ path: file, source })),
        { devMode: true }
      );
    } catch (error) {
      throw new ExtractionFailure(String(error));
    }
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
    this.session?.close();
    this.session = null;
    this.state = null;
  }
}
