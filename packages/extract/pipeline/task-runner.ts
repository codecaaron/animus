import { createRequire } from 'module';

const declared = new Set<string>();

export function declareToolCache(directory: string): void {
  const client = process.env.VP_RUN_NODE_CLIENT_PATH;
  if (!client || declared.has(directory)) return;
  declared.add(directory);
  try {
    const runner = createRequire(client)(client).load() as {
      ignoreInput(path: string): void;
      ignoreOutput(path: string): void;
    } | null;
    runner?.ignoreInput(directory);
    runner?.ignoreOutput(directory);
  } catch {}
}
