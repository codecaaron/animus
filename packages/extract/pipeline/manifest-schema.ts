import type { DynamicPropMeta, RuntimeTables } from './dynamic-prop-config';
import type { FontPreload, PreloadedFontFace } from './font-preloads';
import type { ManifestDiagnostic } from './manifest-diagnostics';
import type { SlotProvenance } from './slot-provenance';
import type { ExtractFileFacts } from './source-ingestion';

export interface ManifestComponentDescriptor {
  file: string;
  binding: string;
  class_name: string;
  extends_from: string | null;
  terminal: string;
  tag: string;
  replacement: string;
  system_prop_names: string[];
  definition_fingerprint: string;
  authoring_order?: ManifestOrderedProp[];
}

export interface ManifestSheets {
  declaration: string;
  global: string;
  base: string;
  variants: string;
  compounds: string;
  states: string;
  system: string;
  custom: string;
}

export interface ManifestComponentSheets {
  base?: string;
  variants?: string;
  compounds?: string;
  states?: string;
  composed_variants?: string;
  composed_compounds?: string;
}

export interface ManifestUsageSpan {
  start: number;
  end: number;
}

export interface ManifestUsageResidueRecord {
  binding: string;
  prop: string;
  file: string;
  span: ManifestUsageSpan;
  kind: string;
}

export interface ManifestCrossFileFacts {
  componentNames: string[];
  classResolvers: string[];
  memberBindings: Record<string, Record<string, string>>;
  renderedComponents: string[];
  variantOptions: Record<string, Record<string, string[]>>;
  stateNames: Record<string, string[]>;
}

export interface ManifestDefinitionAt {
  file: string;
  line?: number;
  column?: number;
}

export interface ManifestEliminatedDetail {
  component: string;
  file: string | null;
  kind: string;
  prop: string | null;
  name: string | null;
  reason: string;
  at: ManifestDefinitionAt | null;
  kept_elsewhere: boolean;
}

export interface ManifestReconciliationReport {
  components_total: number;
  components_extracted: number;
  components_eliminated: number;
  variants_total: number;
  variants_used: number;
  variants_eliminated: number;
  states_total: number;
  states_used: number;
  states_eliminated: number;
  components_forced: number;
  variants_forced: number;
  states_forced: number;
  eliminated_details: ManifestEliminatedDetail[];
}

export type ManifestTiming = {
  parseCount: number;
};

export interface ProjectManifest {
  chainBindings: Record<string, string[]>;
  parseCount: number;
  css: string;
  sheets: ManifestSheets;
  diagnostics: ManifestDiagnostic[];
  report: ManifestReconciliationReport;
  system_prop_map: Record<string, Record<string, string>>;
  dynamic_props: Record<string, DynamicPropMeta>;
  admitted_transforms: Record<string, string>;
  typed_system_props: string[];
  runtime_tables?: RuntimeTables;
  prop_name_lists?: Record<string, string>;
  superseded_by?: Record<string, string[]>;
  slot_provenance?: SlotProvenance;
  system_fingerprint: string;
  reverse_provenance: Record<string, string[]>;
  components: Record<string, ManifestComponentDescriptor>;
  files: Record<string, string[]>;
  builderFiles?: string[];
  missing_inputs?: ManifestMissingInput[];
  font_preloads?: ManifestFontPreload[];
  tag_components?: Record<string, Record<string, string>>;
  tag_declarations?: Record<string, Record<string, string>>;
  as_component_targets?: Record<string, string>;
  unmatched_routes?: string[];
  timing: ManifestTiming;
}

export type PublishedManifest = Omit<ProjectManifest, 'chainBindings'>;

export interface FullProjectManifest extends PublishedManifest {
  fileFacts: Record<string, ExtractFileFacts>;
  crossFile: ManifestCrossFileFacts;
  usageResidue: ManifestUsageResidueRecord[];
  component_fragments: Record<string, ManifestComponentSheets>;
}

export interface ManifestOrderedProp {
  name: string;
  stage: 'variants' | 'states' | 'system' | 'custom';
  rank: number;
  forwarded?: true;
}

export interface ManifestFontPreload extends FontPreload {
  faces: PreloadedFontFace[];
  names: string[];
}

export interface ManifestMissingInput {
  file: string;
  component: string;
  parent: string;
  specifier: string | null;
  base: string | null;
  outcome:
    | 'absent'
    | 'incomplete'
    | 'opaque'
    | 'adapted'
    | 'package'
    | 'unreached'
    | 'not-a-chain'
    | 'failed-parent';
}
