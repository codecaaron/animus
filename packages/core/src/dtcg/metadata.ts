import type { DTCGObject, DTCGTokenType } from './types';

export interface TokenMetadata {
  $type: DTCGTokenType;
  $description?: string;
  $deprecated?: boolean | string;
  $extensions?: DTCGObject;
  hex?: string;
  fieldHex?: { [field: string]: string };
}

export interface GroupMetadata {
  $schema?: string;
  $description?: string;
  $deprecated?: boolean | string;
  $extensions?: DTCGObject;
}

export interface LayerMetadata {
  tokens: { [path: string]: TokenMetadata };
  groups: { [path: string]: GroupMetadata };
}

export interface ResolverMetadata {
  name?: string;
  description?: string;
  set: string;
  setDescription?: string;
  setExtensions?: DTCGObject;
  modifier: string;
  modifierDescription?: string;
  modifierExtensions?: DTCGObject;
}

export interface DTCGMetadata {
  base: LayerMetadata;
  modes?: { [context: string]: LayerMetadata };
  resolver?: ResolverMetadata;
}
