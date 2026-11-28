import type {
  AnimusQuarantineOptions,
  ClosedDynamicImport,
  FontPreloadEntry,
  DiagnosticLevels,
  StaticCssConfig,
} from '@animus-ui/extract/pipeline';

export interface AnimusNextOptions {
  system: string;
  systemExport?: string;
  root?: string;
  exclude?: string[];
  extensions?: string[];
  strict?: boolean;
  diagnostics?: DiagnosticLevels;
  cssImportTarget?: string;
  verbose?: boolean | 'trace';
  prefix?: string;
  prefixContextualVars?: boolean;
  staticCss?: StaticCssConfig;
  targets?: string | string[];
  keepDirSelector?: boolean;
  shortClassNames?: { prefix: string };
  propOrderFile?: boolean;
  minify?: boolean;
  mode?: 'development' | 'production';
  turbopack?: { mode?: 'auto' | 'on' | 'off' };
  phase?: string;
  /** @deprecated Use `turbopack` — same shape, and it wins when both are set. */
  unstable_turbopack?: { mode?: 'off' | 'auto' | 'on' };
  layers?: string[];
  runtimeImport?: string;
  closedDynamicImports?: ClosedDynamicImport[];
  fontPreloads?: FontPreloadEntry[];
  quarantine?: AnimusQuarantineOptions;
}
