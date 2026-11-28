import { existsSync, lstatSync, readdirSync, statSync, watch } from 'fs';
import { dirname, join, relative } from 'path';

import {
  isExcludedPackageRelativePath,
  isPathWithinRoot,
} from '../pipeline/index';
import { COALESCING_WINDOW_MS, CoalescingWindow } from './coalescing-window';
import {
  ANIMUS_ARTIFACT_DIR,
  TURBOPACK_SYSTEM_PROPS_ID,
} from './session-paths';

import type { ExtractionSession } from './extraction-session';

export async function runSessionPipeline(
  session: ExtractionSession
): Promise<void> {
  session.delivery = {
    ...session.delivery,
    systemPropsModuleId: TURBOPACK_SYSTEM_PROPS_ID,
  };
  session.persistAnalysisInputs = true;
  await session.runFullPipeline();
}

const activeWatcherRoots = new Set<string>();

const IGNORED_SEGMENTS = new Set([
  ANIMUS_ARTIFACT_DIR,
  '.next',
  'node_modules',
]);

const CAPACITY_CODES: ReadonlySet<string> = new Set([
  'EMFILE',
  'ENFILE',
  'ENOSPC',
  'EPERM',
]);

function errnoCode<Thrown>(error: Thrown): string | null {
  if (!(error instanceof Object) || !('code' in error)) return null;
  const { code } = error;
  return isIntrinsicString(code) ? code : null;
}

function isIntrinsicString<Value>(value: Value): value is Value & string {
  return typeof value === 'string';
}

interface TreeWatch {
  close(): void;
}

function watchTree(
  root: string,
  watchFn: typeof watch,
  onPath: (abs: string) => void,
  onError: <Thrown>(err: Thrown) => void
): TreeWatch {
  const watchers = new Map<string, ReturnType<typeof watch>>();
  let closed = false;
  const excluded = (path: string): boolean => {
    const rel = relative(root, path);
    return (
      rel !== '' &&
      (isExcludedPackageRelativePath(rel) ||
        rel.split(/[\\/]/).some((segment) => IGNORED_SEGMENTS.has(segment)))
    );
  };
  const add = (dir: string): void => {
    if (closed || watchers.has(dir) || excluded(dir)) return;
    const watcher = watchFn(dir, { recursive: false }, (_event, name) => {
      if (closed) return;
      const abs = name == null ? dir : join(dir, name.toString());
      if (excluded(abs)) return;
      try {
        if (name == null) reconcile(dir);
        else follow(abs);
      } catch (err) {
        onError(err);
        return;
      }
      onPath(abs);
    });
    watcher.on('error', onError);
    watcher.unref?.();
    watchers.set(dir, watcher);
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) add(join(dir, entry.name));
    }
  };
  const drop = (path: string, keep?: ReadonlySet<string>): void => {
    for (const [dir, watcher] of [...watchers]) {
      if (dir !== root && isPathWithinRoot(path, dir) && !keep?.has(dir)) {
        watcher.close();
        watchers.delete(dir);
      }
    }
  };
  const follow = (abs: string): void => {
    let isDirectory = false;
    try {
      isDirectory = lstatSync(abs).isDirectory();
    } catch {}
    if (isDirectory) add(abs);
    else drop(abs);
  };
  const collect = (dir: string, into: Set<string>): void => {
    into.add(dir);
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const child = join(dir, entry.name);
      if (entry.isDirectory() && !excluded(child)) collect(child, into);
    }
  };
  const reconcile = (dir: string): void => {
    const live = new Set<string>();
    try {
      collect(dir, live);
    } catch {
      drop(dir);
      return;
    }
    for (const path of live) add(path);
    drop(dir, live);
  };
  const close = (): void => {
    closed = true;
    for (const watcher of watchers.values()) watcher.close();
    watchers.clear();
  };
  try {
    add(root);
  } catch (err) {
    close();
    throw err;
  }
  return { close };
}

export interface TurbopackWatcherOptions {
  debounceMs?: number;
  watchFn?: typeof watch;
  holdEvents?: boolean;
}

export function startTurbopackWatcher(
  session: ExtractionSession,
  rootDir: string,
  options: TurbopackWatcherOptions = {}
): TurbopackWatchOutcome {
  const {
    debounceMs = COALESCING_WINDOW_MS,
    watchFn = watch,
    holdEvents = false,
  } = options;
  const watched = JSON.stringify([session.sessionId, rootDir]);
  if (activeWatcherRoots.has(watched)) return { kind: 'already-watched' };
  activeWatcherRoots.add(watched);

  session.debounceCeilingMs = debounceMs;

  const pendingPaths = new Set<string>();
  const watchers = new Map<string, ReturnType<typeof watch>>();
  let updateChain: Promise<void> = Promise.resolve();
  let closed = false;
  let died = false;
  let holdingEvents = holdEvents;

  const externalWatchers = new Map<string, TreeWatch>();
  const dependencyWatchers = new Map<
    string,
    { watcher: ReturnType<typeof watch>; files: Set<string> }
  >();
  let pendingOpened = new Map<string, TreeWatch>();
  let capturedDuringSnapshot: string[] = [];

  const externalDiagnosticKey = (root: string): string =>
    `external-watch:${root}`;

  const failureReason = <Thrown>(err: Thrown): string => {
    const code = errnoCode(err);
    if (code !== null && CAPACITY_CODES.has(code)) return `capacity(${code})`;
    if (/inotify|too many/i.test(String(err))) return 'capacity';
    return code ?? 'error';
  };

  const degradeExternalRoot = <Thrown>(root: string, err: Thrown): void => {
    externalWatchers.get(root)?.close();
    externalWatchers.delete(root);
    pendingOpened.get(root)?.close();
    pendingOpened.delete(root);
    const message =
      `ANIMUS_EXTERNAL_WATCH_UNAVAILABLE root=${relative(rootDir, root)} ` +
      `reason=${failureReason(err)} effect=changes in this workspace ` +
      `source may require restart`;
    session.stickyDiagnostics?.set(externalDiagnosticKey(root), message);
    console.warn(`[animus-extract] ${message}`);
  };

  let cyclesInFlight = 0;

  const flush = (): void => {
    const modifiedFiles = new Set<string>();
    const removedFiles = new Set<string>();
    for (const path of pendingPaths) {
      (existsSync(path) ? modifiedFiles : removedFiles).add(path);
    }
    pendingPaths.clear();
    if (closed) return;

    cyclesInFlight++;
    const cycle = session
      .handleWatchUpdate({ modifiedFiles, removedFiles })
      .catch((err) => {
        console.warn(`[animus-extract] watch update failed: ${String(err)}`);
      })
      .finally(() => {
        cyclesInFlight--;
        if (cyclesInFlight > 0) return;
        if (pendingOpened.size > 0 || capturedDuringSnapshot.length > 0) {
          rollbackPendingExternal();
        }
        syncDependencyWatchers();
      });
    updateChain = updateChain.then(() => cycle);
  };

  const coalescing = new CoalescingWindow(flush, debounceMs);

  const rollbackPendingExternal = (): void => {
    for (const watcher of pendingOpened.values()) {
      watcher.close();
    }
    pendingOpened = new Map();
    capturedDuringSnapshot = [];
  };

  const closeAll = (): void => {
    if (closed) return;
    closed = true;
    coalescing.cancel();
    for (const watcher of watchers.values()) {
      watcher.close();
    }
    watchers.clear();
    for (const { watcher } of dependencyWatchers.values()) {
      watcher.close();
    }
    dependencyWatchers.clear();
    for (const watcher of externalWatchers.values()) {
      watcher.close();
    }
    externalWatchers.clear();
    rollbackPendingExternal();
    session.onExternalRootResolved = null;
    session.onExternalRootsCommitted = null;
    activeWatcherRoots.delete(watched);
  };

  const onWatcherError = <Thrown>(err: Thrown): void => {
    died = true;
    closeAll();
    console.warn(
      `[animus-extract] Turbopack dev watcher failed (${String(err)}); source edits require a dev-server restart`
    );
    handle.onDied?.();
  };

  const enqueuePath = (abs: string): void => {
    pendingPaths.add(abs);
    if (holdingEvents) return;
    try {
      session.noteDebouncedWatchEvents?.([abs]);
    } catch (err) {
      console.warn(
        `[animus-extract] Turbopack debounce status update failed: ${String(err)}`
      );
    }
    coalescing.note();
  };

  const onEvent = (baseDir: string, filename: string | Buffer | null): void => {
    if (closed || !filename) return;
    const rel = filename.toString();
    if (rel.split(/[\\/]/).some((segment) => IGNORED_SEGMENTS.has(segment))) {
      return;
    }
    const abs = join(baseDir, rel);
    if (baseDir === rootDir && !watchers.has(abs)) {
      try {
        if (statSync(abs).isDirectory()) addWatcher(abs, true);
      } catch {}
    }
    enqueuePath(abs);
  };

  const onExternalEvent = (
    root: string,
    self: () => TreeWatch | undefined,
    abs: string
  ): void => {
    if (closed) return;
    const watcher = self();
    const active =
      watcher !== undefined && externalWatchers.get(root) === watcher;
    const isPending =
      watcher !== undefined && pendingOpened.get(root) === watcher;
    if (!active && !isPending) return;
    if (isPending && !active) {
      capturedDuringSnapshot.push(abs);
      return;
    }
    enqueuePath(abs);
  };

  const openExternalWatcher = (
    root: string,
    into: Map<string, TreeWatch>
  ): void => {
    try {
      let tree: TreeWatch | undefined;
      tree = watchTree(
        root,
        watchFn,
        (abs) => onExternalEvent(root, () => tree, abs),
        (err) => degradeExternalRoot(root, err)
      );
      into.set(root, tree);
      session.stickyDiagnostics?.delete(externalDiagnosticKey(root));
    } catch (err) {
      degradeExternalRoot(root, err);
    }
  };

  const watchedByRoot = (path: string): boolean => {
    if (
      isPathWithinRoot(rootDir, path) &&
      !relative(rootDir, path)
        .split(/[\\/]/)
        .some((segment) => IGNORED_SEGMENTS.has(segment))
    ) {
      return true;
    }
    return [...externalWatchers.keys()].some((root) =>
      isPathWithinRoot(root, path)
    );
  };

  const syncDependencyWatchers = (): void => {
    if (closed) return;
    const wanted = new Map<string, Set<string>>();
    const plan = session.watchPlan();
    for (const path of [...plan.files, ...plan.missing]) {
      if (watchedByRoot(path)) continue;
      const files = wanted.get(dirname(path)) ?? new Set<string>();
      files.add(path);
      wanted.set(dirname(path), files);
    }
    for (const [dir, { watcher }] of [...dependencyWatchers]) {
      if (wanted.has(dir)) continue;
      watcher.close();
      dependencyWatchers.delete(dir);
    }
    for (const [dir, files] of wanted) {
      const existing = dependencyWatchers.get(dir);
      if (existing) {
        existing.files = files;
        continue;
      }
      try {
        const watcher = watchFn(dir, { recursive: false }, (_event, name) => {
          if (closed || !name) return;
          const abs = join(dir, name.toString());
          if (dependencyWatchers.get(dir)?.files.has(abs)) enqueuePath(abs);
        });
        watcher.on('error', (err) => {
          watcher.close();
          dependencyWatchers.delete(dir);
          console.warn(
            `[animus-extract] dependency watch on ${dir} failed (${String(err)}); its changes require a dev-server restart`
          );
        });
        watcher.unref?.();
        dependencyWatchers.set(dir, { watcher, files });
      } catch (err) {
        if (errnoCode(err) === 'ENOENT') continue;
        console.warn(
          `[animus-extract] dependency watch on ${dir} unavailable (${String(err)}); its changes require a dev-server restart`
        );
      }
    }
  };

  const addWatcher = (dir: string, recursive: boolean): void => {
    const watcher = watchFn(dir, { recursive }, (_event, filename) =>
      onEvent(dir, filename)
    );
    watcher.on('error', onWatcherError);
    watcher.unref?.();
    watchers.set(dir, watcher);
  };

  try {
    addWatcher(rootDir, false);
    for (const entry of readdirSync(rootDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || IGNORED_SEGMENTS.has(entry.name)) continue;
      addWatcher(join(rootDir, entry.name), true);
    }
  } catch (err) {
    closeAll();
    console.warn(
      `[animus-extract] Turbopack dev watcher unavailable (${String(err)}); source edits require a dev-server restart`
    );
    return { kind: 'unavailable' };
  }

  for (const root of session.externalWatchRoots ?? []) {
    openExternalWatcher(root, externalWatchers);
  }
  syncDependencyWatchers();

  session.onExternalRootResolved = (root: string): void => {
    if (closed) return;
    if (externalWatchers.has(root) || pendingOpened.has(root)) return;
    openExternalWatcher(root, pendingOpened);
  };
  session.onExternalRootsCommitted = (roots: string[]): void => {
    if (closed) return;
    const admitted = new Set(roots);
    for (const [root, watcher] of pendingOpened) {
      externalWatchers.set(root, watcher);
    }
    pendingOpened = new Map();
    for (const [root, watcher] of [...externalWatchers]) {
      if (!admitted.has(root)) {
        watcher.close();
        externalWatchers.delete(root);
      }
    }
    for (const abs of capturedDuringSnapshot.splice(0)) {
      enqueuePath(abs);
    }
  };

  const handle: TurbopackWatcherHandle = {
    close: closeAll,
    get died() {
      return died;
    },
    onDied: null,
    deliverHeldEvents: () => {
      holdingEvents = false;
      syncDependencyWatchers();
      try {
        const changed = session.changedSystemDependency();
        if (changed !== undefined) enqueuePath(changed);
      } catch (err) {
        console.warn(
          `[animus-extract] Turbopack startup dependency check failed: ${String(err)}`
        );
      }
      if (pendingPaths.size > 0) coalescing.flush();
      return updateChain;
    },
    settle: () => updateChain,
  };
  return { kind: 'started', handle };
}

export type TurbopackWatchOutcome =
  | { kind: 'started'; handle: TurbopackWatcherHandle }
  | { kind: 'already-watched' }
  | { kind: 'unavailable' };

export interface TurbopackWatcherHandle {
  close(): void;
  readonly died: boolean;
  onDied: (() => void) | null;
  settle(): Promise<void>;
  deliverHeldEvents(): Promise<void>;
}
