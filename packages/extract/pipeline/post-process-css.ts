import browserslist from 'browserslist';
import {
  browserslistToTargets,
  Features,
  transform as lcssTransform,
} from 'lightningcss';

import {
  hostFinding,
  LOWERED_DIR_SELECTOR,
  POST_PROCESSING_FAILED,
  severityFor,
  surfaceManifestDiagnostics,
} from './manifest-diagnostics';

import type { ManifestDiagnostic } from './manifest-diagnostics';

export type LightningTargets = ReturnType<typeof browserslistToTargets>;

export type LightningFeatures = { include?: number; exclude?: number };

export type HostLightning = {
  targets: LightningTargets;
  features: LightningFeatures;
};

type SourcedLightningTargets = {
  targets: LightningTargets;
  source: string;
};

export function resolveLightningTargets(
  explicitTargets: string | string[] | undefined,
  rootDir: string
): LightningTargets {
  return lightningTargetsFor(explicitTargets, rootDir).targets;
}

export function lightningTargetsFor(
  explicitTargets: string | string[] | undefined,
  rootDir: string,
  host?: SourcedLightningTargets
): SourcedLightningTargets {
  if (explicitTargets) {
    return {
      targets: browserslistToTargets(browserslist(explicitTargets)),
      source: 'the targets option',
    };
  }
  const configured = browserslist.loadConfig({ path: rootDir }) !== undefined;
  if (host && !configured) return host;
  const detected = browserslist(undefined, { path: rootDir });
  return {
    targets: browserslistToTargets(
      detected.length > 0 ? detected : browserslist('defaults')
    ),
    source: configured ? 'the browserslist config' : 'browserslist defaults',
  };
}

export function describeLightningTargets(targets: LightningTargets): string {
  return Object.entries(targets)
    .flatMap(([browser, packed]) => {
      if (packed === undefined) return [];
      const parts = [packed >>> 16, (packed >> 8) & 0xff, packed & 0xff];
      while (parts.length > 1 && parts.at(-1) === 0) parts.pop();
      return [`${browser} ${parts.join('.')}`];
    })
    .join(', ');
}

type TransformOptions = {
  minify: boolean;
  targets: LightningTargets;
  keepDirSelector?: boolean;
  features?: LightningFeatures;
};

const kept: { options: string; css: string; code: string }[] = [];
const TRANSFORMS_KEPT = 2;

function enumerableTargets(targets: LightningTargets): LightningTargets {
  const own: LightningTargets = {};
  for (const browser in targets) {
    const name = browser as keyof LightningTargets;
    own[name] = targets[name];
  }
  return own;
}

function transformOnce(css: string, opts: TransformOptions): string {
  const keepDirSelector = opts.keepDirSelector ?? false;
  const targets = enumerableTargets(opts.targets);
  const features = keepDirSelector
    ? keptDirFeatures(opts.features)
    : {
        include: opts.features?.include ?? 0,
        exclude: opts.features?.exclude ?? 0,
      };
  const options = JSON.stringify([opts.minify, targets, features]);
  const hit = kept.find(
    (entry) => entry.options === options && entry.css === css
  );
  if (hit) return hit.code;
  const code = lcssTransform({
    filename: 'animus-extracted.css',
    code: Buffer.from(css),
    minify: opts.minify,
    targets,
    ...features,
  }).code.toString();
  kept.unshift({ options, css, code });
  kept.length = Math.min(kept.length, TRANSFORMS_KEPT);
  return code;
}

export function postProcessCss(
  css: string,
  opts: TransformOptions & {
    reportFailure?: (diagnostic: ManifestDiagnostic) => void;
    onLoweredDir?: () => void;
  }
): string {
  if (!css) return css;
  let code: string;
  try {
    code = transformOnce(css, opts);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    const failure = hostFinding(
      POST_PROCESSING_FAILED,
      'stylesheet',
      'post-processing',
      `Lightning CSS post-processing failed, so it ships unprocessed: ${msg}`
    );
    const report =
      opts.reportFailure ??
      ((d) =>
        surfaceManifestDiagnostics({ diagnostics: [d] }, (line) =>
          // eslint-disable-next-line no-console
          console.warn(`[animus] ${line}`)
        ));
    report(failure);
    return css;
  }
  if (
    opts.onLoweredDir &&
    !opts.keepDirSelector &&
    css.includes(':dir(') &&
    !code.includes(':dir(')
  ) {
    opts.onLoweredDir();
  }
  return code;
}

export function keptDirFeatures(own: LightningFeatures = {}) {
  const exclude = (own.exclude ?? 0) | Features.DirSelector;
  const include = (own.include ?? 0) & ~Features.DirSelector;
  if ((own.exclude ?? 0) & Features.Selectors) return { include, exclude };
  return { include: include | Features.IsSelector, exclude };
}

export function loweredDirDiagnostic(
  by: string,
  option: string
): ManifestDiagnostic {
  return {
    file: 'stylesheet',
    component: ':dir()',
    kind: 'warn',
    message:
      `${by} lowers :dir() to :lang() over right-to-left language codes for ` +
      `${option}, so an element that sets only dir="rtl" or dir="ltr" does ` +
      'not match those rules. Set keepDirSelector: true to keep :dir() as ' +
      `written, or raise ${option} to browsers that support it (Chrome 120, ` +
      'Firefox 49, Safari 16.4).',
    code: LOWERED_DIR_SELECTOR,
    severity: severityFor(LOWERED_DIR_SELECTOR),
  };
}
