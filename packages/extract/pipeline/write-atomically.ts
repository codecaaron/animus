import { mkdirSync, renameSync, writeFileSync } from 'fs';
import { basename, dirname, join } from 'path';

export function writeAtomically(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmpPath = join(dirname(path), `.${basename(path)}.${process.pid}.tmp`);
  writeFileSync(tmpPath, content);
  renameSync(tmpPath, path);
}
