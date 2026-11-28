import { resolve } from 'path';

import type { PluginContext } from './context';

export function invalidateFileModules(
  ctx: PluginContext,
  relPaths: string[]
): number {
  const server = ctx.devServer;
  if (!server || relPaths.length === 0) return 0;

  const graphs: any[] = server.environments
    ? Object.values(server.environments)
        .map((env: any) => env?.moduleGraph)
        .filter(Boolean)
    : [server.moduleGraph].filter(Boolean);

  let total = 0;
  for (const relPath of relPaths) {
    const absPath = resolve(ctx.rootDir, relPath);
    let fileCount = 0;
    for (const graph of graphs) {
      const nodes = new Set<any>();
      const byFile = graph.getModulesByFile?.(absPath);
      if (byFile) for (const mod of byFile) nodes.add(mod);
      const byId = graph.getModuleById?.(absPath);
      if (byId) nodes.add(byId);
      for (const mod of nodes) {
        graph.invalidateModule(mod);
        fileCount++;
      }
    }
    if (fileCount > 0) {
      ctx.trace(
        `HMR invalidate: ${relPath} (plan changed, ${fileCount} nodes)`
      );
    }
    total += fileCount;
  }
  return total;
}
