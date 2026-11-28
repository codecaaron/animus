export const EXIT_SIGINT = 130;
export const EXIT_SIGTERM = 143;

const SHUTDOWN_SIGNALS = [
  ['SIGINT', EXIT_SIGINT],
  ['SIGTERM', EXIT_SIGTERM],
] as const;

type ShutdownStage = 'armed' | 'draining' | 'released';

export interface ShutdownOutcome {
  exitCode: number;
  signal: string;
  abandoned: boolean;
}

export interface ShutdownHandlers {
  release: (outcome: ShutdownOutcome) => void;
  drain?: (exitCode: number, signal: string) => Promise<void>;
}

export function installShutdownSignals({
  release,
  drain,
}: ShutdownHandlers): () => void {
  let stage: ShutdownStage = 'armed';
  const registered = SHUTDOWN_SIGNALS.map(([signal, exitCode]) => {
    const listener = (): void => {
      if (stage === 'released') return;
      if (stage === 'draining') {
        stage = 'released';
        release({ exitCode, signal, abandoned: true });
        process.exit(exitCode);
      } else if (drain === undefined) {
        stage = 'released';
        release({ exitCode, signal, abandoned: false });
      } else {
        stage = 'draining';
        void (async () => {
          try {
            await drain(exitCode, signal);
          } catch {}
          if (stage !== 'draining') return;
          stage = 'released';
          release({ exitCode, signal, abandoned: false });
        })();
      }
    };
    process.on(signal, listener);
    return { signal, listener } as const;
  });
  return () => {
    for (const { signal, listener } of registered) {
      process.removeListener(signal, listener);
    }
  };
}
