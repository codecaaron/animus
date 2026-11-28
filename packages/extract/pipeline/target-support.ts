import { transform } from 'lightningcss';

import { CSS_SUPPORT } from './css-support-table';
import { UNSUPPORTED_FEATURE } from './manifest-diagnostics';

import type { ManifestDiagnostic } from './manifest-diagnostics';
import type { HostLightning, LightningTargets } from './post-process-css';

export interface UnsupportedFeature {
  feature: string;
  targets: string[];
}

const SUPPORT_COLUMN = {
  chrome: 'chrome',
  android: 'chrome_android',
  edge: 'edge',
  firefox: 'firefox',
  safari: 'safari',
  ios_saf: 'safari_ios',
} as const satisfies Partial<
  Record<keyof LightningTargets, (typeof CSS_SUPPORT.browsers)[number]>
>;

const FEATURE_NAMES = new Map(
  CSS_SUPPORT.features.map((entry) => {
    const at = entry.indexOf('=');
    return [entry.slice(0, at), entry.slice(at + 1)] as const;
  })
);

const SECTIONS = [
  ['property', CSS_SUPPORT.properties],
  ['at-rule', CSS_SUPPORT.atRules],
  ['function', CSS_SUPPORT.functions],
] as const;

function packedVersion(written: string): number {
  const [major = 0, minor = 0, patch = 0] = written.split('.').map(Number);
  return (major << 16) | (minor << 8) | patch;
}

function describedVersion(packed: number): string {
  const parts = [packed >>> 16, (packed >> 8) & 0xff, packed & 0xff];
  while (parts.length > 1 && parts.at(-1) === 0) parts.pop();
  return parts.join('.');
}

export function unsupportedFeatures(
  targets: LightningTargets
): Map<string, UnsupportedFeature> {
  const checked = Object.entries(targets).flatMap(([browser, packed]) => {
    if (packed === undefined || !Object.hasOwn(SUPPORT_COLUMN, browser)) {
      return [];
    }
    const column = SUPPORT_COLUMN[browser as keyof typeof SUPPORT_COLUMN];
    return [
      {
        label: `${browser} ${describedVersion(packed)}`,
        cell: CSS_SUPPORT.browsers.indexOf(column) + 2,
        packed,
      },
    ];
  });
  const found = new Map<string, UnsupportedFeature>();
  for (const [kind, rows] of SECTIONS) {
    for (const row of rows) {
      const cells = row.split(' ');
      const lacking = checked
        .filter(({ cell, packed }) => {
          const since = cells[cell];
          return since === '-' || packed < packedVersion(since!);
        })
        .map(({ label }) => label);
      if (lacking.length === 0) continue;
      found.set(`${kind}:${cells[0]}`, {
        feature: FEATURE_NAMES.get(cells[1]!) ?? cells[1]!,
        targets: lacking,
      });
    }
  }
  return found;
}

function probe(diagnostic: ManifestDiagnostic): string | undefined {
  const emitted = diagnostic.emitted;
  if (emitted === undefined) return undefined;
  if (diagnostic.reason === 'unsupported-at-rule') {
    return `${emitted.replaceAll('&', '.a')}{.a{color:red}}`;
  }
  return `.a{${emitted}}`;
}

function needle(diagnostic: ManifestDiagnostic): string | undefined {
  const [kind, name] = diagnostic.feature?.split(/:(.*)/) ?? [];
  if (name === undefined) return undefined;
  if (kind === 'property') return `${name}:`;
  if (kind === 'function') return `${name}(`;
  return `@${name}`;
}

function lowered(
  css: string,
  sought: string,
  lightning: HostLightning
): boolean {
  const run = (targets: LightningTargets | undefined) =>
    transform({
      filename: 'animus-target-probe.css',
      code: Buffer.from(css),
      minify: true,
      targets,
      include: lightning.features.include ?? 0,
      exclude: lightning.features.exclude ?? 0,
    }).code.toString();
  try {
    const output = run({ ...lightning.targets });
    return (
      !output.toLowerCase().includes(sought.toLowerCase()) ||
      output !== run(undefined)
    );
  } catch {
    return false;
  }
}

export function withoutLoweredFeatures(
  diagnostics: ManifestDiagnostic[],
  lightning: HostLightning
): ManifestDiagnostic[] {
  const verdicts = new Map<string, boolean>();
  return diagnostics.filter((diagnostic) => {
    if (diagnostic.code !== UNSUPPORTED_FEATURE) return true;
    const css = probe(diagnostic);
    const sought = needle(diagnostic);
    if (css === undefined || sought === undefined) return true;
    const key = `${sought}\n${css}`;
    let gone = verdicts.get(key);
    if (gone === undefined) {
      gone = lowered(css, sought, lightning);
      verdicts.set(key, gone);
    }
    return !gone;
  });
}
