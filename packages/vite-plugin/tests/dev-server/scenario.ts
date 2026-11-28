export interface DevArtifacts {
  staticCss: string;
  componentCss: string;
  systemProps: string;
  staticRevision: number;
  componentRevision: number;
  systemPropsRevision: number;
}

export interface DevServerAdapter {
  readonly name: string;
  start(root: string): Promise<void>;
  read(): Promise<DevArtifacts>;
  requestSource(projectRelativePath: string): Promise<string>;
  requestUrl(url: string): Promise<string>;
  indexHtml(): Promise<string>;
  close(): Promise<void>;
  trace?(): string[];
  hotUpdatePaths?(): string[];
  hotErrors?(): string[];
  isModuleWarm?(projectRelativePath: string): boolean;
}

export function renderTrace(adapter: DevServerAdapter, lastLines = 60): string {
  const lines = adapter.trace?.() ?? [];
  if (lines.length === 0) return '';
  return `\nEvent trace (last ${Math.min(lastLines, lines.length)} of ${lines.length}):\n${lines
    .slice(-lastLines)
    .join('\n')}`;
}

export interface UntilOptions {
  what: string;
  timeoutMs?: number;
  everyMs?: number;
  reassert?: () => void;
  describe?: () => string | Promise<string>;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_EVERY_MS = 25;
const REASSERT_EVERY_POLLS = 40;

export async function until<T>(
  probe: () => T | false | Promise<T | false>,
  options: UntilOptions
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const everyMs = options.everyMs ?? DEFAULT_EVERY_MS;
  const startedAt = Date.now();
  let attempts = 0;

  for (;;) {
    const last = await probe();
    attempts += 1;
    if (last !== false) return last;
    if (options.reassert && attempts % REASSERT_EVERY_POLLS === 0) {
      options.reassert();
    }

    const elapsed = Date.now() - startedAt;
    if (elapsed >= timeoutMs) {
      const rendered = options.describe
        ? await options.describe()
        : '(no reporter supplied)';
      throw new Error(
        `until(${options.what}) gave up after ${elapsed}ms / ${attempts} polls. ` +
          `Last observed: ${rendered}`
      );
    }
    await new Promise((resolve) => setTimeout(resolve, everyMs));
  }
}

export function createWatcherBarrier(
  writeSentinel: (marker: string) => void,
  read: () => Promise<DevArtifacts>,
  describeExtra?: () => string
): () => Promise<void> {
  let counter = 0;
  return async () => {
    counter += 1;
    const marker = `${100 + counter}px`;
    writeSentinel(marker);
    await until(
      async () => (await read()).componentCss.includes(marker) || false,
      {
        what: `watcher barrier #${counter} (sentinel padding ${marker})`,
        reassert: () => writeSentinel(marker),
        describe: async () =>
          `sentinel ${marker} absent from component CSS:\n${(await read()).componentCss}${describeExtra?.() ?? ''}`,
      }
    );
  };
}

export function canonicalizeCss(css: string): string {
  return css.replace(/\s+/g, ' ').trim();
}
