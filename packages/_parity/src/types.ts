export type UnitSurface = {
  css: string;
  code: Record<string, string>;
  hasComponents: Record<string, boolean>;
  diagnostics: string[];
  observables: {
    componentFragmentKeys: string[];
    reverseProvenanceEdges: string[];
    systemPropMapJson: string;
    dynamicPropsJson: string;
    sheetsJson: string;
    componentFragmentsJson: string;
  };
  parseCount: number | null;
};

export interface CorpusUnit {
  id: string;
  files: Array<{ path: string; source: string }>;
  configSource: 'test-system';
}

export type ArtifactClass =
  | 'css'
  | 'code'
  | 'observables'
  | 'diagnostics'
  | 'css-validity';

export type CssClassification =
  | 'formatting'
  | 'rule-order'
  | 'selector'
  | 'value';

export interface Divergence {
  unit: string;
  artifact: ArtifactClass;
  detail: string;
  baselineSha256: string;
  candidateSha256: string;
  classification?: CssClassification;
  registered?: RegisterEntry;
}

export type RegisterCategory =
  | 'intentional-correctness'
  | 'ordering'
  | 'known-quirk';

export interface RegisterEntry {
  unit: string;
  artifact: ArtifactClass | 'any';
  category: RegisterCategory;
  note: string;
  status: 'active' | 'anticipated';
  baselineSha256?: string;
  candidateSha256?: string;
}

export interface FamilyDecl {
  family: string;
  units: string[];
  expectedVerdict: 'identical' | 'registered-divergence';
  registerCategory?: RegisterCategory;
  note?: string;
}
