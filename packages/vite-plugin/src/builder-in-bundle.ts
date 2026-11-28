import {
  effectiveLevel,
  systemBuilderShippedDiagnostic,
} from '@animus-ui/extract/pipeline';
import { readFileSync } from 'fs';
import { dirname, isAbsolute, join, relative, resolve } from 'path';

import type { PluginContext } from './context';
import type { Rolldown } from 'vite';

const BUILDER_PACKAGES: ReadonlySet<string> = new Set([
  '@animus-ui/core',
  '@animus-ui/react',
]);

const SYSTEM_EXPORTS: ReadonlySet<string> = new Set([
  'createSystem',
  'createCoreSystem',
  'SystemBuilder',
  'CoreSystemBuilder',
]);
const THEME_EXPORTS: ReadonlySet<string> = new Set([
  'createTheme',
  'ThemeBuilder',
]);

interface ModuleLinks {
  readonly isEntry: boolean;
  readonly importers: readonly string[];
  readonly dynamicImporters: readonly string[];
  readonly importedIds: readonly string[];
}

export function reportShippedBuilder(
  ctx: PluginContext,
  bundle: Rolldown.OutputBundle,
  moduleInfo: (id: string) => ModuleLinks | null
): void {
  const policy = ctx.diagnosticPolicy();
  const level = effectiveLevel(
    systemBuilderShippedDiagnostic('', { system: [] }),
    policy
  );
  if (level === 'off' || (level === 'info' && !ctx.verbose)) return;
  let diagnostics;
  try {
    const owners = new PackageOwners();
    const ownedBySystem = (id: string) => owners.systemInstanceOf(id) !== null;
    const renderedModules = new Set(
      Object.values(bundle).flatMap((file) =>
        file.type === 'chunk'
          ? Object.entries(file.modules)
              .filter(([, module]) => module.renderedLength > 0)
              .map(([id]) => id)
          : []
      )
    );
    let holders: BuilderHolders | undefined;
    diagnostics = Object.values(bundle).flatMap((file) => {
      if (file.type !== 'chunk') return [];
      const rendering: BuilderModules = {
        system: [],
        theme: [],
      };
      for (const [id, module] of Object.entries(file.modules)) {
        const names = module.renderedExports;
        const system = names.some((name) => SYSTEM_EXPORTS.has(name));
        const theme = names.some((name) => THEME_EXPORTS.has(name));
        if ((!system && !theme) || !ownedBySystem(id)) continue;
        if (system) rendering.system.push(id);
        if (theme) rendering.theme.push(id);
      }
      if (rendering.system.length === 0 && rendering.theme.length === 0) {
        return [];
      }
      holders ??= builderHolders(ctx, moduleInfo);
      const chainTo = (kind: 'system' | 'theme') => {
        if (rendering[kind].length === 0) return undefined;
        const instances = new Set(
          rendering[kind].map((id) => owners.systemInstanceOf(id))
        );
        const admitted = holders![kind].filter(
          (id) =>
            renderedModules.has(id) &&
            (moduleInfo(id)?.importedIds ?? []).some((dep) =>
              instances.has(owners.systemInstanceOf(dep))
            )
        );
        const targets = admitted.length > 0 ? admitted : rendering[kind];
        return importChain(targets, moduleInfo, renderedModules)
          .filter((id) => !ownedBySystem(id))
          .map((id) => relative(ctx.rootDir, id));
      };
      return [
        systemBuilderShippedDiagnostic(file.fileName, {
          system: chainTo('system'),
          theme: chainTo('theme'),
        }),
      ];
    });
  } catch (err) {
    ctx.log(`system builder check skipped: ${String(err)}`);
    return;
  }
  if (diagnostics.length === 0) return;
  ctx.surfaceDiagnostics(diagnostics);
}

class PackageOwners {
  private readonly byDir = new Map<string, OwningPackage | null>();

  systemInstanceOf(id: string): string | null {
    const owning = this.packageOf(id);
    return owning?.name != null && BUILDER_PACKAGES.has(owning.name)
      ? owning.dir
      : null;
  }

  private packageOf(id: string): OwningPackage | null {
    if (!isAbsolute(id) || id.includes('?')) return null;
    return this.inDir(dirname(id));
  }

  private inDir(dir: string): OwningPackage | null {
    const known = this.byDir.get(dir);
    if (known !== undefined) return known;
    let owning: OwningPackage | null;
    try {
      const manifest = JSON.parse(
        readFileSync(join(dir, 'package.json'), 'utf8')
      ) as { name?: string };
      owning = { name: manifest.name ?? null, dir };
    } catch {
      const parent = dirname(dir);
      owning = parent === dir ? null : this.inDir(parent);
    }
    this.byDir.set(dir, owning);
    return owning;
  }
}

interface OwningPackage {
  readonly name: string | null;
  readonly dir: string;
}

interface BuilderModules {
  system: string[];
  theme: string[];
}

interface BuilderHolders {
  readonly system: readonly string[];
  readonly theme: readonly string[];
}

function builderHolders(
  ctx: PluginContext,
  moduleInfo: (id: string) => ModuleLinks | null
): BuilderHolders {
  const corpus = ctx.session?.corpus;
  if (!corpus) return { system: [], theme: [] };
  const entries = [...corpus.published.analysisEntries].map(
    ([path, { hash, source }]) => ({ path, hash, source })
  );
  const system = new Set<string>();
  const theme = new Set<string>();
  for (const [path, facts] of Object.entries(corpus.facts(entries).files)) {
    const id = resolve(ctx.rootDir, path);
    for (const fact of facts.imports) {
      if (!BUILDER_PACKAGES.has(fact.source)) continue;
      if (fact.imported === 'createSystem') system.add(id);
      if (fact.imported === 'createTheme') theme.add(id);
    }
  }
  const inGraph = (ids: Set<string>) =>
    [...ids].filter((id) => moduleInfo(id) !== null);
  return { system: inGraph(system), theme: inGraph(theme) };
}

function importChain(
  targets: readonly string[],
  moduleInfo: (id: string) => ModuleLinks | null,
  rendered: ReadonlySet<string>
): string[] {
  const weight = (id: string) => (rendered.has(id) ? 0 : 1);
  const cost = new Map<string, number>();
  const toward = new Map<string, string>();
  const queue: string[] = [];
  for (const target of targets) {
    cost.set(target, weight(target));
    if (weight(target) === 0) queue.unshift(target);
    else queue.push(target);
  }
  const done = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (done.has(id)) continue;
    done.add(id);
    const info = moduleInfo(id);
    if (info === null) continue;
    if (info.isEntry) {
      const chain: string[] = [id];
      for (let at = toward.get(id); at !== undefined; at = toward.get(at)) {
        chain.push(at);
      }
      return chain;
    }
    for (const importer of [...info.importers, ...info.dynamicImporters]) {
      if (done.has(importer)) continue;
      const step = weight(importer);
      const reached = cost.get(id)! + step;
      if (reached >= (cost.get(importer) ?? Infinity)) continue;
      cost.set(importer, reached);
      toward.set(importer, id);
      if (step === 0) queue.unshift(importer);
      else queue.push(importer);
    }
  }
  return [];
}
