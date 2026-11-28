import type { ManifestMissingInput, ProjectManifest } from './manifest-schema';

export interface ServedFiles {
  listed: ReadonlySet<string>;
  dropped: ReadonlyMap<string, ManifestMissingInput>;
  builders?: ReadonlySet<string>;
}

export function servedFiles(
  manifest: Pick<ProjectManifest, 'files' | 'missing_inputs' | 'builderFiles'>
): ServedFiles {
  const dropped = new Map<string, ManifestMissingInput>();
  for (const input of manifest.missing_inputs ?? []) {
    if (input.outcome === 'failed-parent') continue;
    if (!dropped.has(input.file)) dropped.set(input.file, input);
  }
  return {
    listed: new Set(
      Object.entries(manifest.files ?? {})
        .filter(([, ids]) => ids.length > 0)
        .map(([file]) => file)
    ),
    dropped,
    builders: new Set(manifest.builderFiles ?? []),
  };
}

export function droppedExtensionMessage(drop: ManifestMissingInput): string {
  const from = drop.specifier === null ? '' : ` from '${drop.specifier}'`;
  return (
    `[animus-extract] cannot serve ${drop.file}: '${drop.component}' ` +
    `extends '${drop.parent}'${from}, which the analysis could not resolve ` +
    `(${drop.outcome}); serving it untransformed would render it without ` +
    `its styles. Make the parent an analysed Animus component, or remove ` +
    `the extension.`
  );
}
