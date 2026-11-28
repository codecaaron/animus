import {
  assembleStylesheet,
  COMPONENT_ELIMINABLE,
  COMPONENT_ELIMINATED,
  hostFinding,
  validateLayerOrder,
} from '@animus-ui/extract/pipeline';
import { existsSync, readFileSync } from 'fs';
import { basename, dirname, isAbsolute, join } from 'path';

import { sweepAbandonedCopyDirs } from './asset-copy-dirs';

import type { PluginContext } from './context';
import type {
  HostResolve,
  ManifestDiagnostic,
} from '@animus-ui/extract/pipeline';

const NOT_EXPORTED =
  /"\.\/([^"]+)" is not exported under the conditions \[[^\]]*\] from package (.+) \(see exports field in \2\/package\.json\)\.?$/;

export function unexportedAssetFile(error: Error): string | null {
  const refused = NOT_EXPORTED.exec(String(error?.message));
  const packageDir = refused?.[2];
  if (
    packageDir === undefined ||
    !isAbsolute(packageDir) ||
    !existsSync(join(packageDir, 'package.json'))
  ) {
    throw error;
  }
  const file = join(packageDir, refused![1]!);
  return existsSync(file) ? file : null;
}

export async function runBuildStart(
  ctx: PluginContext,
  resolveSpecifier: HostResolve,
  emitAsset?: (fileName: string, source: Uint8Array) => string
): Promise<void> {
  ctx.assetPassComplete = false;
  ctx.assetUrlBySpecifier.clear();
  ctx.assetResolutionFailures.clear();

  if (ctx.options.layers) {
    validateLayerOrder(ctx.options.layers);
    ctx.log(`Custom layers: [${ctx.options.layers.join(', ')}]`);
  }

  const session = ctx.session ?? ctx.createSession();
  ctx.excludeMatcher = session.scanConfig.excludeMatcher;
  ctx.extensionsSet = session.scanConfig.extensionsSet;
  session.reattach();
  session.hostResolve = resolveSpecifier;
  if (ctx.isProd) await session.runFullPipeline();
  else await ctx.runAttempt((started) => started.runFullPipeline());
  if (ctx.verbose) {
    const propCount = Object.keys(JSON.parse(ctx.system.propConfigJson)).length;
    const groupCount = Object.keys(
      JSON.parse(ctx.system.groupRegistryJson)
    ).length;
    ctx.log(
      `System loaded: ${propCount} props, ${groupCount} groups (${Math.round(session.systemLoadMs)}ms)`
    );
  }

  const assetSpecifiers = ctx.sheetAssetSpecifiers();
  ctx.assetSourceBySpecifier.clear();
  if (ctx.assetCopyDir !== null)
    sweepAbandonedCopyDirs(dirname(ctx.assetCopyDir));
  for (const specifier of assetSpecifiers) {
    const resolvedPath =
      await resolveSpecifier(specifier).catch(unexportedAssetFile);
    if (!resolvedPath) {
      ctx.assetUnresolvable(specifier);
      continue;
    }
    if (emitAsset) {
      try {
        const referenceId = emitAsset(
          basename(resolvedPath),
          readFileSync(resolvedPath)
        );
        ctx.assetUrlBySpecifier.set(
          specifier,
          `__VITE_ASSET__${referenceId}__`
        );
      } catch (err) {
        ctx.assetFallback(
          specifier,
          `[animus-extract] failed to emit asset() specifier ${specifier}: ${String(err)}`,
          err
        );
      }
    } else {
      try {
        ctx.assetUrlBySpecifier.set(
          specifier,
          ctx.devAssetUrl(specifier, resolvedPath)
        );
      } catch (err) {
        ctx.assetFallback(
          specifier,
          `[animus-extract] failed to copy asset() specifier ${specifier}: ${String(err)}`,
          err
        );
      }
    }
  }
  ctx.assetPassComplete = true;

  if (ctx.storedManifest) {
    const report = ctx.storedManifest.report;
    ctx.log(
      `Reconciliation: ${report.components_extracted} kept, ${report.variants_eliminated} variants pruned, ${report.states_eliminated} states pruned`
    );

    const eliminated: ManifestDiagnostic[] = [];
    for (const d of report.eliminated_details) {
      if (d.kind === 'component') {
        eliminated.push(
          hostFinding(COMPONENT_ELIMINATED, d.component, 'eliminated', d.reason)
        );
      } else if (d.kind === 'prospective_component' && !ctx.emissionProd) {
        eliminated.push(
          hostFinding(
            COMPONENT_ELIMINABLE,
            d.component,
            'would be eliminated in production',
            d.reason
          )
        );
      } else if (d.kind === 'variant') {
        ctx.trace(`${d.component} variant '${d.name}' pruned: ${d.reason}`);
      } else if (d.kind === 'state') {
        ctx.trace(`${d.component} state '${d.name}' pruned: ${d.reason}`);
      } else if (d.kind === 'compound') {
        ctx.trace(`${d.component} compound ${d.name} pruned: ${d.reason}`);
      }
    }
    ctx.surfaceDiagnostics(eliminated);

    ctx.log(
      `CSS: ${ctx.resolvedComponentCss.length} bytes (${Object.keys(ctx.storedManifest.components).length} components)`
    );

    if (!ctx.isProd) {
      const staticCss = assembleStylesheet({
        layers: ctx.options.layers,
        variableCss: ctx.variableCss,
        globalCss: ctx.globalCss,
      });
      const staticSize = staticCss.length;
      const componentSize = ctx.resolvedComponentCss.length;
      ctx.log(
        `Delivery: split mode — static ${staticSize} bytes, components ${componentSize} bytes (adopted stylesheet)`
      );
    } else if (ctx.splitsStylesheet) {
      ctx.log(
        'Delivery: split mode (production), linking each slice from the page'
      );
    } else {
      ctx.log('Delivery: single file mode (production)');
    }
  }

  const { declaration } = assembleStylesheet({
    layers: ctx.options.layers,
    variableCss: '',
    globalCss: '',
    split: true,
  });
  ctx.layerDeclaration = declaration;

  if (ctx.options.verify) {
    ctx.runSelfVerify();
  }
}
