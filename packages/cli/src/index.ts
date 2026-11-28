import {
  AnimusConfigError,
  REPLACEABLE_DEFAULT_EXCLUDE,
  STRUCTURAL_EXCLUDE,
} from '@animus-ui/extract/pipeline';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { AgentProject } from './agent-project';
import { EnvironmentFailure, err, runBuild, UsageFailure } from './build';
import {
  inferredRootNotice,
  locateProject,
  projectResolvedConfig,
  resolveCliConfig,
} from './config';
import { formatCssAudit, runCssAudit } from './css-audit';
import { runMcpServer } from './mcp';
import { checkTokens, exportTokens } from './tokens';
import {
  formatTypesAliasReport,
  PromotionIncompleteError,
  runTypesAlias,
} from './types-packet';
import { runWatch } from './watch';
import { MANIFEST_FILE } from './writer';

import type { CheckInput } from './agent-project';
import type { CliFlags } from './config';
import type { TypesAliasReport } from './types-packet';
import type { SessionLogger } from '@animus-ui/extract/session';

export { renderFontPreloads } from '@animus-ui/extract/pipeline';
export type { FontPreload } from '@animus-ui/extract/pipeline';
export type {
  AnimusDescription,
  DescribedBreakpoint,
  DescribedColorModes,
  DescribedComponent,
  DescribedCondition,
  DescribedDeclarationScale,
  DescribedGroup,
  DescribedKeyframes,
  DescribedPositionTry,
  DescribedProp,
  DescribedScale,
  DescribedSelector,
  DescribedToken,
  DescribedVariant,
  DescribedViewTransition,
} from './describe';
export { defineConfig } from './config';
export type { AnimusCliConfig, CliNamespaceOptions } from './config';
export type {
  CheckDiagnostic,
  CheckedComponent,
  CheckedDynamicProp,
  CheckedFile,
  CheckedSkip,
  CheckLevel,
  CheckReport,
} from './check';

export const EXIT_OK = 0;
export const EXIT_EXTRACTION = 1;
export const EXIT_USAGE = 2;
export const EXIT_ENVIRONMENT = 3;
export const EXIT_INSTALL = 4;

const USAGE = `animus — standalone Animus extraction

Usage:
  animus build [options]      One-shot extraction to the artifact directory
  animus watch [options]      Long-lived watch: republish on change; ready,
                              per-cycle failures, and degradation on stderr
  animus print-config [opts]  Print the fully resolved configuration (JSON)
  animus lint-files [opts]    Write only the .animus files the animus lint
                              rules read, without a dev server
  animus css audit [opts]     Report what would shrink the shipped CSS,
                              ranked by measured Brotli savings; reads a
                              full manifest and the built output, writes
                              nothing
  animus types alias <declDir> --out <dir> --probes <dir> [opts]
                              Turn compiler declaration output into a
                              validated packet with shared registry aliases,
                              promoted to --out only when every check passes
  animus describe [opts]      Print the design system as one JSON document
                              (the AnimusDescription type): tokens with
                              values and CSS variables, declaration scales,
                              color modes, props, groups, selector and
                              condition aliases, keyframes, position-try
                              rules, view transitions, and each component's
                              element, variants, states and prop groups
  animus check <file...> [opts]
                              Analyse the named sources against the system
                              without building or writing anything, and
                              print JSON (the CheckReport type): components,
                              skipped and dynamic props, token misses, other
                              diagnostics with codes, and each component's
                              CSS; exits 1 when one has an error-level
                              finding
  animus mcp [opts]           Model Context Protocol server on stdio with
                              the tools describe_system, list_components
                              and check_source; the system stays loaded
                              between calls
  animus tokens export [opts] Print the built theme as a DTCG JSON document
  animus tokens check <file>  Report whether Animus can import a DTCG file

Options:
  --system <path>     SystemInstance module (required unless configured)
  --root <path>       Root every relative input resolves against
  --config <path>     Explicit config file (default: animus.config.* in root)
  --out-dir <path>    Artifact directory (default: <root>/.animus)
  --exclude <glob>    Exclusion (repeatable). With the config file's exclude,
                      REPLACES the defaults (${REPLACEABLE_DEFAULT_EXCLUDE.join(', ')});
                      exclude: [] in the config file means none.
                      ${STRUCTURAL_EXCLUDE.join(', ')} are always excluded
  --condition <name>  Export condition the app's bundler resolves packages
                      with (repeatable, in its order; config: cli.conditions),
                      as Vite's resolve.conditions, so the build reads the
                      files the bundler does
  --mode <m>          'development' | 'production' (default: production)
  --targets <query>   Browserslist query for CSS lowering
  --strict            Fail on inputs that could not be read or resolved,
                      and on classified unsupported Animus declarations
  --kit               build only: also write the kit descriptor, animus.json,
                      at the root, for the kit to export as ./animus.json
  --fail-on-degraded  watch only: exit 3 instead of running with unwatched
                      roots (degradation is otherwise reported and tolerated)
  --verbose           Verbose logging (stderr): phase checkpoints,
                      summaries and timing
  --trace             The trace tier (config: verbose: 'trace'); the CLI
                      has no per-item lines yet, so it logs what --verbose
                      logs
  --print-config      Alias of the print-config command
  --manifest <path>   css audit: the full manifest \`animus build --verbose\`
                      writes, or one a host captured (default:
                      manifest.json in --out-dir)
  --dist <path>       css audit: the built output (default: <root>/dist)
  --json              css audit, types alias: print the report as one JSON
                      document on stdout instead of text on stderr
  --out <dir>         types alias: the packet directory (required); replaced
                      only when it is a packet this command wrote.
                      tokens export: the file to write instead of stdout
  --project <path>    types alias: the producer tsconfig the checks inherit
                      options from (default: tsconfig.json)
  --probes <dir>      types alias: consumer probe files (required), checked
                      against the ordinary declarations and the packet
  --anchor <m>#<x>    types alias: a system declaration outside the packet,
                      as module specifier and export (repeatable)
  --tsc <path>        types alias: the tsc entry (default: the project's
                      typescript)
  --stdin-filepath <path>
                      check: also read a source from stdin and check it as
                      this file, which need not exist
  --version           Print the @animus-ui/cli version
  --help              This text

Exit codes: 0 success · 1 extraction failure · 2 config error · 3 engine
failure · 4 the animus install could not be loaded
Shutdown signals: SIGINT exits 130, SIGTERM 143 (lock released, last-good kept)
`;

type ErrorMessageValue =
  | object
  | string
  | number
  | bigint
  | boolean
  | symbol
  | null
  | undefined;

interface ErrorMessageHolder {
  message?: ErrorMessageValue;
}

function readThrownMessage<Thrown>(error: Thrown): ErrorMessageValue {
  return (error as Thrown & ErrorMessageHolder).message;
}

export function exitCodeFor<Thrown>(error: Thrown): number {
  if (error instanceof UsageFailure || error instanceof AnimusConfigError) {
    return EXIT_USAGE;
  }
  if (error instanceof EnvironmentFailure) return EXIT_ENVIRONMENT;
  return EXIT_EXTRACTION;
}

function reportUsageError(reason: string): void {
  console.error(`[animus] ${reason}`);
  console.error(USAGE);
  process.exitCode = EXIT_USAGE;
}

const CLI_OPTIONS = {
  system: { type: 'string' },
  root: { type: 'string' },
  config: { type: 'string' },
  'out-dir': { type: 'string' },
  exclude: { type: 'string', multiple: true },
  condition: { type: 'string', multiple: true },
  mode: { type: 'string' },
  targets: { type: 'string' },
  strict: { type: 'boolean' },
  verbose: { type: 'boolean' },
  trace: { type: 'boolean' },
  kit: { type: 'boolean' },
  'fail-on-degraded': { type: 'boolean' },
  'print-config': { type: 'boolean' },
  manifest: { type: 'string' },
  dist: { type: 'string' },
  json: { type: 'boolean' },
  out: { type: 'string' },
  project: { type: 'string' },
  probes: { type: 'string' },
  anchor: { type: 'string', multiple: true },
  tsc: { type: 'string' },
  'stdin-filepath': { type: 'string' },
  help: { type: 'boolean' },
  version: { type: 'boolean' },
} as const;

function commandOf(argv: readonly string[]): string | undefined {
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--') return argv[index + 1];
    if (arg.startsWith('--')) {
      const name = arg.slice(2);
      const takesValue = Object.entries(CLI_OPTIONS).some(
        ([option, config]) => option === name && config.type === 'string'
      );
      if (takesValue) index += 1;
      continue;
    }
    if (!arg.startsWith('-')) return arg;
  }
  return undefined;
}

export async function main(
  argv: string[] = process.argv.slice(2),
  version?: string
): Promise<void> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: CLI_OPTIONS,
    });
  } catch (error) {
    const reason = String(readThrownMessage(error));
    reportUsageError(reason);
    if (commandOf(argv) === 'types' && argv.includes('--json')) {
      printTypesAliasOutcome(EXIT_USAGE, [reason]);
    }
    return;
  }

  const { values, positionals } = parsed;
  const typesJson = positionals[0] === 'types' && values.json === true;
  if (values.version) {
    if (typesJson) printTypesAliasInfo('version', version ?? 'unknown');
    else console.log(version ?? 'unknown');
    process.exitCode = EXIT_OK;
    return;
  }
  if (values.help || positionals.length === 0) {
    console.error(USAGE);
    process.exitCode =
      positionals.length === 0 && !values.help ? EXIT_USAGE : EXIT_OK;
    if (typesJson) printTypesAliasInfo('help');
    return;
  }

  const command = positionals[0];
  const subcommand = SUBCOMMANDS.get(command);
  const ownFlags = subcommand?.flags ?? BUILD_FLAGS;
  const foreign = Object.keys(values).filter((flag) => !ownFlags.has(flag));
  if (foreign.length > 0) {
    const reason = `--${foreign[0]} is not an option of '${subcommand?.label ?? command}'`;
    reportUsageError(reason);
    if (command === 'types' && values.json) {
      printTypesAliasOutcome(EXIT_USAGE, [reason]);
    }
    return;
  }
  if (command === 'css') {
    await runCssAuditCommand(positionals.slice(1), values);
    return;
  }
  if (command === 'types') {
    await runTypesAliasCommand(positionals.slice(1), values);
    return;
  }
  if (command === 'tokens') {
    await runTokensCommand(positionals.slice(1), values);
    return;
  }
  if (command === 'describe' || command === 'check' || command === 'mcp') {
    await runAgentCommand(command, positionals.slice(1), values, version);
    return;
  }
  if (positionals.length > 1) {
    reportUsageError(
      `Unexpected argument '${positionals[1]}' — one command per invocation`
    );
    return;
  }
  if (
    command !== 'build' &&
    command !== 'watch' &&
    command !== 'print-config' &&
    command !== 'lint-files'
  ) {
    reportUsageError(`Unknown command '${command}'`);
    return;
  }

  const flags = {
    system: values.system,
    root: values.root,
    config: values.config,
    outDir: values['out-dir'],
    strict: values.strict,
    verbose: values.trace ? ('trace' as const) : values.verbose,
    mode: values.mode,
    targets: values.targets,
    exclude: values.exclude,
    conditions: values.condition,
  };

  const cwd = process.cwd();
  try {
    const config = await resolveCliConfig(flags, cwd);
    const rootNotice = inferredRootNotice(config, cwd);
    if (rootNotice !== null) err(rootNotice);

    if (command === 'print-config' || values['print-config']) {
      console.log(JSON.stringify(projectResolvedConfig(config), null, 2));
      process.exitCode = EXIT_OK;
      return;
    }

    if (command === 'build') {
      await runBuild(config, { kit: values.kit === true });
      process.exitCode = EXIT_OK;
      return;
    }

    if (command === 'lint-files') {
      await runBuild(config, { lintFilesOnly: true });
      process.exitCode = EXIT_OK;
      return;
    }

    process.exitCode = await runWatch(config, {
      failOnDegraded: values['fail-on-degraded'] === true,
    });
  } catch (error) {
    console.error(`[animus] ${String(readThrownMessage(error) ?? error)}`);
    process.exitCode = exitCodeFor(error);
  }
}

const CSS_AUDIT_FLAGS = new Set([
  'root',
  'config',
  'out-dir',
  'manifest',
  'dist',
  'json',
]);
const TYPES_ALIAS_FLAGS = new Set([
  'out',
  'project',
  'probes',
  'anchor',
  'tsc',
  'json',
]);
const BUILD_FLAGS = new Set([
  'system',
  'root',
  'config',
  'out-dir',
  'exclude',
  'condition',
  'mode',
  'targets',
  'strict',
  'verbose',
  'trace',
  'kit',
  'fail-on-degraded',
  'print-config',
  'help',
]);
const AGENT_FLAGS = new Set([
  'system',
  'root',
  'config',
  'out-dir',
  'exclude',
  'condition',
  'strict',
  'verbose',
]);
const SUBCOMMANDS = new Map([
  ['css', { label: 'css audit', flags: CSS_AUDIT_FLAGS }],
  ['types', { label: 'types alias', flags: TYPES_ALIAS_FLAGS }],
  ['describe', { label: 'describe', flags: AGENT_FLAGS }],
  [
    'check',
    { label: 'check', flags: new Set([...AGENT_FLAGS, 'stdin-filepath']) },
  ],
  ['mcp', { label: 'mcp', flags: AGENT_FLAGS }],
  [
    'tokens',
    { label: 'tokens', flags: new Set(['system', 'root', 'config', 'out']) },
  ],
]);

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function runAgentCommand(
  command: 'describe' | 'check' | 'mcp',
  operands: string[],
  values: {
    system?: string;
    root?: string;
    config?: string;
    'out-dir'?: string;
    exclude?: string[];
    condition?: string[];
    strict?: boolean;
    verbose?: boolean;
    'stdin-filepath'?: string;
  },
  version: string | undefined
): Promise<void> {
  if (command !== 'check' && operands.length > 0) {
    reportUsageError(`'${command}' takes no arguments`);
    return;
  }
  const stdinPath = values['stdin-filepath'];
  if (command === 'check' && operands.length === 0 && stdinPath === undefined) {
    reportUsageError("'check' needs a file or --stdin-filepath <path>");
    return;
  }
  const flags: CliFlags = {
    system: values.system,
    root: values.root,
    config: values.config,
    outDir: values['out-dir'],
    strict: values.strict,
    exclude: values.exclude,
    conditions: values.condition,
  };
  const log = (line: string): void => {
    if (values.verbose === true) console.error(line);
  };
  const logger: SessionLogger = { info: log, warn: log, error: log };
  let project: AgentProject | null = null;
  try {
    const cwd = process.cwd();
    const config = await resolveCliConfig(flags, cwd);
    const rootNotice = inferredRootNotice(config, cwd);
    if (rootNotice !== null) err(rootNotice);
    project = new AgentProject(config, logger);
    if (command === 'mcp') {
      await project.load();
      await runMcpServer(project, version ?? 'unknown');
      process.exitCode = EXIT_OK;
      return;
    }
    if (command === 'describe') {
      console.log(JSON.stringify(await project.describe(), null, 2));
      process.exitCode = EXIT_OK;
      return;
    }
    const entries: CheckInput[] = operands.map((path) => ({
      path: resolve(cwd, path),
    }));
    if (stdinPath !== undefined) {
      entries.push({
        path: resolve(cwd, stdinPath),
        source: await readStdin(),
      });
    }
    const report = await project.check(entries);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.ok ? EXIT_OK : EXIT_EXTRACTION;
  } catch (error) {
    console.error(`[animus] ${String(readThrownMessage(error) ?? error)}`);
    process.exitCode = exitCodeFor(error);
  } finally {
    project?.close();
  }
}

async function runTokensCommand(
  operands: string[],
  values: { system?: string; root?: string; config?: string; out?: string }
): Promise<void> {
  const [subcommand, ...rest] = operands;
  if (subcommand === 'check') {
    if (rest.length !== 1) {
      reportUsageError("'tokens check' takes one DTCG document");
      return;
    }
    if (Object.keys(values).length > 0) {
      reportUsageError(
        `--${Object.keys(values)[0]} is not an option of 'tokens check'`
      );
      return;
    }
  } else if (subcommand !== 'export' || rest.length > 0) {
    reportUsageError(
      subcommand === undefined
        ? "'tokens' needs a subcommand: export or check <file>"
        : `Unknown tokens subcommand '${operands.join(' ')}'`
    );
    return;
  }
  const cwd = process.cwd();
  try {
    if (subcommand === 'check') {
      await checkTokens(resolve(cwd, rest[0]));
      console.log(`${rest[0]}: Animus can import this document`);
      process.exitCode = EXIT_OK;
      return;
    }
    const config = await resolveCliConfig(
      { system: values.system, root: values.root, config: values.config },
      cwd
    );
    const rootNotice = inferredRootNotice(config, cwd);
    if (rootNotice !== null) err(rootNotice);
    const document = await exportTokens(config);
    if (values.out === undefined) process.stdout.write(document);
    else writeFileSync(resolve(cwd, values.out), document);
    process.exitCode = EXIT_OK;
  } catch (error) {
    console.error(`[animus] ${String(readThrownMessage(error) ?? error)}`);
    process.exitCode = exitCodeFor(error);
  }
}

async function runCssAuditCommand(
  subcommand: string[],
  values: {
    root?: string;
    config?: string;
    'out-dir'?: string;
    manifest?: string;
    dist?: string;
    json?: boolean;
  }
): Promise<void> {
  if (subcommand.length !== 1 || subcommand[0] !== 'audit') {
    reportUsageError(
      subcommand.length === 0
        ? "'css' needs a subcommand: audit"
        : `Unknown css subcommand '${subcommand.join(' ')}'`
    );
    return;
  }
  try {
    const { root, outDir } = await locateProject(
      { root: values.root, config: values.config, outDir: values['out-dir'] },
      process.cwd()
    );
    const report = await runCssAudit({
      manifest: resolve(root, values.manifest ?? join(outDir, MANIFEST_FILE)),
      dist: resolve(root, values.dist ?? 'dist'),
      root,
    });
    if (values.json) console.log(JSON.stringify(report, null, 2));
    else process.stderr.write(formatCssAudit(report));
    process.exitCode = EXIT_OK;
  } catch (error) {
    console.error(`[animus] ${String(readThrownMessage(error) ?? error)}`);
    process.exitCode = exitCodeFor(error);
  }
}

function typesAliasOutcome(exitCode: number): string {
  switch (exitCode) {
    case EXIT_OK:
      return 'promoted';
    case EXIT_USAGE:
      return 'refused';
    case EXIT_ENVIRONMENT:
      return 'no-typescript';
    default:
      return 'failed';
  }
}

function printTypesAliasOutcome(
  exitCode: number,
  reasons: string[],
  report?: TypesAliasReport
): void {
  const outcome = typesAliasOutcome(exitCode);
  console.log(
    JSON.stringify({ outcome, exitCode, reasons, ...report }, null, 2)
  );
}

interface TypesAliasInfo {
  outcome: 'help' | 'version';
  exitCode: number;
  reasons: string[];
  version?: string;
}

function printTypesAliasInfo(
  outcome: TypesAliasInfo['outcome'],
  version?: string
): void {
  const document: TypesAliasInfo = { outcome, exitCode: EXIT_OK, reasons: [] };
  if (version !== undefined) document.version = version;
  console.log(JSON.stringify(document, null, 2));
}

async function runTypesAliasCommand(
  subcommand: string[],
  values: {
    out?: string;
    project?: string;
    probes?: string;
    anchor?: string[];
    tsc?: string;
    json?: boolean;
  }
): Promise<void> {
  const exit = (
    exitCode: number,
    reasons: string[],
    report?: TypesAliasReport
  ): void => {
    process.exitCode = exitCode;
    if (values.json) printTypesAliasOutcome(exitCode, reasons, report);
  };
  const refuse = (reason: string): void => {
    reportUsageError(reason);
    exit(EXIT_USAGE, [reason]);
  };
  if (subcommand[0] !== 'alias' || subcommand.length !== 2) {
    refuse(
      subcommand[0] === 'alias'
        ? "'types alias' takes one declaration directory"
        : "'types' needs a subcommand: alias <declDir>"
    );
    return;
  }
  if (values.out === undefined || values.probes === undefined) {
    refuse("'types alias' needs --out <dir> and --probes <dir>");
    return;
  }
  const cwd = process.cwd();
  const outDir = resolve(cwd, values.out);
  try {
    const report = await runTypesAlias({
      declDir: resolve(cwd, subcommand[1]),
      outDir,
      project: resolve(cwd, values.project ?? 'tsconfig.json'),
      probesDir: resolve(cwd, values.probes),
      anchors: values.anchor ?? [],
      tsc: values.tsc === undefined ? undefined : resolve(cwd, values.tsc),
    });
    if (!values.json) {
      process.stderr.write(formatTypesAliasReport(report, outDir));
    }
    exit(EXIT_OK, [], report);
  } catch (error) {
    const message = String(readThrownMessage(error) ?? error);
    console.error(`[animus] ${message}`);
    const reasons = message.split('\n');
    if (!(error instanceof PromotionIncompleteError)) {
      console.error(`[animus] ${outDir} was not changed.`);
      reasons.push(`${outDir} was not changed.`);
    }
    exit(exitCodeFor(error), reasons);
  }
}
