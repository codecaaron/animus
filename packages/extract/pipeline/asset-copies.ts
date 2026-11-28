import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'fs';
import { basename, extname, join } from 'path';

import { contentHash } from './content-hash';

export interface AssetCopy {
  fileName: string;
  digest: string;
  bytes: Buffer;
}

export function writeAssetCopy(
  sourcePath: string,
  assetsDir: string
): AssetCopy {
  const bytes = readFileSync(sourcePath);
  const digest = contentHash(bytes);
  const ext = extname(sourcePath);
  const fileName = `${basename(sourcePath, ext)}.${digest.slice(0, 8)}${ext}`;
  if (!existsSync(assetsDir)) mkdirSync(assetsDir, { recursive: true });
  const copyPath = join(assetsDir, fileName);
  if (!existsSync(copyPath)) writeFileSync(copyPath, bytes);
  return { fileName, digest, bytes };
}

export function pruneStaleAssets(
  assetsDir: string,
  expected: ReadonlySet<string>
): void {
  if (!existsSync(assetsDir)) return;
  let entries: string[];
  try {
    entries = readdirSync(assetsDir);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (expected.has(entry)) continue;
    try {
      unlinkSync(join(assetsDir, entry));
    } catch {}
  }
}
