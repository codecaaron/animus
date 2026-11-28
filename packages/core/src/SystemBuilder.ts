import { AnimusCore } from './AnimusCore';
import { type AssetRef } from './asset.js';
import {
  type AtRuleValue,
  BUILT_IN_CONDITIONS,
  type ConditionAliasMap,
  mergeConditions,
  type NarrowedAliases,
  type RegistryBrand,
  type ReservedByConditionRegistry,
  type ReservedBySelectorRegistry,
  serializeConditionMap,
  type UnprefixedConditionAlias,
  type UnprefixedSelectorAlias,
} from './conditions';
import { isDeclarationProp, validateDeclarationProp } from './declarations';
import { fallbackMembersOf } from './firstThatWorks';
import {
  type KeyframeFrameMap,
  type Keyframes,
  keyframes as keyframesImpl,
} from './keyframes';
import { serializeBlock } from './named';
import {
  type PositionTries,
  type PositionTryDescriptor,
  type PositionTryDescriptors,
  positionTries as positionTriesImpl,
} from './positionTry';
import {
  BUILT_IN_SELECTORS,
  mergeSelectors,
  type SelectorAliasMap,
  serializeSelectorMap,
} from './selectors';
import {
  areTransformsEqual,
  linkAuthoredCallable,
  NamedTransform,
  TransformFn,
} from './transforms/createTransform';
import {
  type BuiltInConditionAlias,
  type BuiltInSelectorAlias,
  Prop,
  SystemProp,
  ThemedCSSInputProps,
} from './types/config';
import { AbstractProps } from './types/props';
import {
  type ViewTransitions,
  type ViewTransitionSlot,
  type ViewTransitionSlots,
  viewTransitions as viewTransitionsImpl,
} from './viewTransition';

type SerializedPropEntry =
  | SerializedValuePropEntry
  | SerializedDeclarationPropEntry;

interface SerializedDeclarationPropEntry {
  kind: 'declarations';
  scale: string;
  members: string[];
}

interface SerializedValuePropEntry {
  property: string;
  properties?: string[];
  scale?: string | Record<string, string | number> | (string | number)[];
  transform?: string;
  transformId?: string;
  currentVar?: string;
  negative?: boolean;
  strict?: true;
}

export type GlobalStyleMap = Record<string, Record<string, any>>;

export interface FontFaceUrlSrc {
  url: string | AssetRef;
  format?: string;
  tech?: string;
  local?: never;
}

export interface FontFaceLocalSrc {
  local: string;
  url?: never;
  format?: never;
  tech?: never;
}

export type FontFaceSrc = FontFaceUrlSrc | FontFaceLocalSrc;

export interface FontFace {
  family: string;
  src: FontFaceSrc[];
  weight?: string;
  style?: string;
  display?: string;
  unicodeRange?: string;
  stretch?: string;
  sizeAdjust?: string;
  ascentOverride?: string;
  descentOverride?: string;
  lineGapOverride?: string;
  fontFeatureSettings?: string;
  fontVariationSettings?: string;
  preload?: boolean;
}

export interface GlobalStyleBlock {
  __brand: 'GlobalStyleBlock';
  styles: GlobalStyleMap;
  fontFaces?: FontFace[];
  unlayered?: true;
}

export type GlobalStylesFactory<
  PropReg extends Record<string, SystemProp> = Record<string, SystemProp>,
> = {
  (fontFaces: readonly FontFace[]): GlobalStyleBlock;
  <Map extends Record<string, AbstractProps>>(
    styles: {
      readonly [K in keyof Map]: ThemedCSSInputProps<Map[K], PropReg>;
    },
    options?: { fontFaces?: readonly FontFace[]; unlayered?: boolean }
  ): GlobalStyleBlock;
};

export type CreateKeyframesFactory<
  PropReg extends Record<string, SystemProp> = Record<string, SystemProp>,
> = <Frames extends Record<string, Record<string, AbstractProps>>>(frames: {
  readonly [N in keyof Frames]: {
    readonly [S in keyof Frames[N]]: ThemedCSSInputProps<Frames[N][S], PropReg>;
  };
}) => Keyframes<{
  readonly [N in keyof Frames]: KeyframeFrameMap;
}>;

export type CreatePositionTryFactory = <
  Map extends Record<string, PositionTryDescriptors>,
>(
  tries: Map & {
    readonly [N in keyof Map]: {
      readonly [K in Exclude<keyof Map[N], PositionTryDescriptor>]: never;
    };
  }
) => PositionTries<Map>;

export type CreateViewTransitionsFactory<
  PropReg extends Record<string, SystemProp> = Record<string, SystemProp>,
> = <
  Transitions extends Record<
    string,
    Partial<Record<ViewTransitionSlot, AbstractProps>>
  >,
>(transitions: {
  readonly [N in keyof Transitions]: {
    readonly [S in keyof Transitions[N]]: ThemedCSSInputProps<
      Transitions[N][S],
      PropReg
    >;
  } & {
    readonly [S in Exclude<keyof Transitions[N], ViewTransitionSlot>]: never;
  };
}) => ViewTransitions<{
  readonly [N in keyof Transitions]: ViewTransitionSlots;
}>;

type IncludableSystem = {
  toConfig(): SerializedConfig;
  getRegistrySnapshot?(): RegistrySnapshot;
};

export interface RegistrySnapshot {
  props: Record<string, SystemProp>;
  groups: Record<string, readonly string[]>;
  selectors: SelectorAliasMap;
  conditions: ConditionAliasMap;
}

export interface RegisterableKeyframes {
  readonly __brand: 'Keyframes';
  readonly __frames: object;
}

export interface RegisterablePositionTries {
  readonly __brand: 'PositionTries';
  readonly __tries: object;
}

export interface RegisterableViewTransitions {
  readonly __brand: 'ViewTransitions';
  readonly __transitions: object;
}

export interface RegisterableGlobalStyles {
  readonly __brand: 'GlobalStyleBlock';
  readonly styles: object;
}

export type KeyframesFrameData = Record<
  string,
  { readonly name: string; readonly frames: KeyframeFrameMap }
>;

export interface VocabularyKeyframesEntry {
  readonly name: string;
  readonly frames: KeyframesFrameData;
}

export type PositionTryData = Record<
  string,
  { readonly name: string; readonly descriptors: PositionTryDescriptors }
>;

export interface VocabularyPositionTryEntry {
  readonly name: string;
  readonly tries: PositionTryData;
}

export type ViewTransitionData = Record<
  string,
  { readonly name: string; readonly slots: ViewTransitionSlots }
>;

export interface VocabularyViewTransitionEntry {
  readonly name: string;
  readonly transitions: ViewTransitionData;
}

export interface VocabularyGlobalStyleEntry {
  readonly name: string;
  readonly styles: GlobalStyleMap;
  readonly fontFaces?: readonly FontFace[];
  readonly unlayered?: true;
}

export interface VocabularyCollisionEntry {
  readonly code: 'animus.vocabulary.collision';
  readonly name: string;
  readonly winner: string;
  readonly loser: string;
}

export interface VocabularyLegacyVerbEntry {
  readonly code: 'animus.vocabulary.legacy-verb';
  readonly verb: 'from' | 'includes';
  readonly source: string;
  readonly names: readonly string[];
}

export interface VocabularyRecord {
  readonly version: 1 | 2;
  readonly keyframes: readonly VocabularyKeyframesEntry[];
  readonly positionTries?: readonly VocabularyPositionTryEntry[];
  readonly viewTransitions?: readonly VocabularyViewTransitionEntry[];
  readonly globalStyles: readonly VocabularyGlobalStyleEntry[];
  readonly collisions: readonly VocabularyCollisionEntry[];
  readonly legacyVerbs: readonly VocabularyLegacyVerbEntry[];
}

type VocabularyEntryInput =
  | { kind: 'keyframes'; name: string; frames: KeyframesFrameData }
  | { kind: 'positionTry'; name: string; tries: PositionTryData }
  | {
      kind: 'viewTransitions';
      name: string;
      transitions: ViewTransitionData;
    }
  | {
      kind: 'globalStyles';
      name: string;
      styles: GlobalStyleMap;
      fontFaces?: readonly FontFace[];
      unlayered?: true;
    };

type VocabularyEntryState = VocabularyEntryInput & { origin: string };

const witnessedDefinitions = new WeakMap<
  VocabularyLegacyVerbEntry,
  ReadonlyMap<string, object>
>();

function definitionOf(entry: VocabularyEntryInput): object {
  switch (entry.kind) {
    case 'keyframes':
      return entry.frames;
    case 'positionTry':
      return entry.tries;
    case 'viewTransitions':
      return entry.transitions;
    case 'globalStyles':
      return entry.styles;
  }
}

function legacyVerbWitness(
  source: IncludableSystem,
  verb: 'from' | 'includes',
  sourceIndex: number
): VocabularyLegacyVerbEntry | null {
  const record = (
    source as { getVocabularyRecord?(): VocabularyRecord }
  ).getVocabularyRecord?.();
  if (!record) return null;
  const definitions = new Map<string, object>([
    ...record.keyframes.map((entry) => [entry.name, entry.frames] as const),
    ...(record.positionTries ?? []).map(
      (entry) => [entry.name, entry.tries] as const
    ),
    ...(record.viewTransitions ?? []).map(
      (entry) => [entry.name, entry.transitions] as const
    ),
    ...record.globalStyles.map((entry) => [entry.name, entry.styles] as const),
  ]);
  if (definitions.size === 0) return null;
  const witness: VocabularyLegacyVerbEntry = {
    code: 'animus.vocabulary.legacy-verb',
    verb,
    source: `${verb} source #${sourceIndex}`,
    names: [...definitions.keys()],
  };
  witnessedDefinitions.set(witness, definitions);
  return witness;
}

const freezeBlocks = <Block extends object>(
  blocks: Readonly<Record<string, Block>>
): Readonly<Record<string, Block>> =>
  Object.freeze(
    Object.fromEntries(
      Object.entries(blocks).map(([key, block]) => [
        key,
        Object.freeze({ ...block }),
      ])
    )
  );

const snapshotEntries = <Entry extends { readonly name: string }>(
  entries: Readonly<Record<string, Entry>>,
  copy: (entry: Entry) => Entry
): Readonly<Record<string, Entry>> =>
  Object.freeze(
    Object.fromEntries(
      Object.entries(entries).map(([key, entry]) => [
        key,
        Object.freeze(copy(entry)),
      ])
    )
  );

function registeredPayloads<Payload>(
  method: string,
  factory: string,
  brand: string,
  field: string,
  map: Readonly<Record<string, unknown>>
): [string, Payload][] {
  return Object.entries(map).map(([name, value]) => {
    const branded = value as Record<string, unknown> | null | undefined;
    if (
      !branded ||
      branded.__brand !== brand ||
      typeof branded[field] !== 'object'
    ) {
      throw new TypeError(
        `${method}: "${name}" is not a ${factory} collection — register ` +
          'the factory return value itself.'
      );
    }
    return [name, branded[field] as Payload];
  });
}

function holdsFallbacks(value: unknown): boolean {
  if (value === null || typeof value !== 'object') return false;
  return (
    fallbackMembersOf(Object(value)) !== undefined ||
    Object.values(value).some(holdsFallbacks)
  );
}

function assertOneBodyPerName(entries: readonly VocabularyEntryState[]): void {
  const bodies = new Map<string, { identity: string; at: string }>();
  const claim = (name: string, body: AbstractProps, at: string) => {
    const identity = serializeBlock(body);
    const held = bodies.get(name);
    if (!held) {
      bodies.set(name, { identity, at });
    } else if (held.identity !== identity) {
      throw new Error(
        `seal: ${held.at} and ${at} are different bodies under one ` +
          `generated name "${name}" — the rule emitted later would apply ` +
          'to both; change one of them.'
      );
    }
  };
  for (const entry of entries) {
    if (entry.kind === 'keyframes') {
      for (const [key, { name, frames }] of Object.entries(entry.frames)) {
        claim(name, frames, `keyframes ${entry.name}.${key}`);
      }
    } else if (entry.kind === 'positionTry') {
      for (const [key, { name, descriptors }] of Object.entries(entry.tries)) {
        claim(name, descriptors, `position try ${entry.name}.${key}`);
      }
    } else if (entry.kind === 'viewTransitions') {
      for (const [key, { name, slots }] of Object.entries(entry.transitions)) {
        claim(name, slots, `view transition ${entry.name}.${key}`);
      }
    }
  }
}

function mergeVocabularyEntries(
  existingEntries: readonly VocabularyEntryState[],
  existingCollisions: readonly VocabularyCollisionEntry[],
  incoming: ReadonlyArray<VocabularyEntryInput>,
  incomingOrigin: string
): {
  entries: VocabularyEntryState[];
  collisions: VocabularyCollisionEntry[];
} {
  const entries = existingEntries.map((entry) => ({ ...entry }));
  const collisions = [...existingCollisions];
  for (const input of incoming) {
    const existingIndex = entries.findIndex(
      (entry) => entry.name === input.name
    );
    if (existingIndex !== -1) {
      const loser = entries[existingIndex];
      collisions.push({
        code: 'animus.vocabulary.collision',
        name: input.name,
        winner: incomingOrigin,
        loser: loser.origin,
      });
      // oxlint-disable-next-line no-console
      console.warn(
        `animus: vocabulary "${input.name}" is registered by both ` +
          `${loser.origin} and ${incomingOrigin} — ${incomingOrigin} wins; ` +
          'rename one entry [animus.vocabulary.collision]'
      );
      entries.splice(existingIndex, 1);
    }
    entries.push({ ...input, origin: incomingOrigin });
  }
  return { entries, collisions };
}

declare const VOCABULARY_COLLISION_BRAND: unique symbol;

export interface VocabularyNameCollision<Name extends string> {
  readonly [VOCABULARY_COLLISION_BRAND]: `Vocabulary name "${Name}" is already registered on this system`;
}

declare const VOCABULARY_INDEX_SIGNATURE: unique symbol;

export interface VocabularyIndexSignatureRejected {
  readonly [VOCABULARY_INDEX_SIGNATURE]: 'vocabulary registration requires literal keys — an index-signature map cannot prove its names';
}

export type LiteralKeyMap<M> = string extends keyof M
  ? VocabularyIndexSignatureRejected
  : unknown;

export declare const VOCABULARY_BRAND: unique symbol;

export type SealedCoreSystemInstance<
  PropReg extends Record<string, SystemProp>,
  GroupReg extends Record<string, (keyof PropReg)[]>,
  Conds extends string = never,
  Sels extends string = never,
  Vocab extends string = never,
> = CoreSystemInstance<PropReg, GroupReg, Conds, Sels, Vocab> & {
  getVocabularyRecord(): VocabularyRecord;
  readonly [VOCABULARY_BRAND]?: [Vocab];
};

export type VocabularyOf<S> = S extends {
  readonly [VOCABULARY_BRAND]?: [infer V];
}
  ? Extract<V, string>
  : never;

export interface CoreSystemBundle<
  PropReg extends Record<string, SystemProp>,
  GroupReg extends Record<string, (keyof PropReg)[]>,
  Conds extends string = never,
  Sels extends string = never,
  Vocab extends string = never,
> {
  system: CoreSystemInstance<PropReg, GroupReg, Conds, Sels, never>;
  createGlobalStyles: GlobalStylesFactory<PropReg>;
  createKeyframes: CreateKeyframesFactory<PropReg>;
  createPositionTry: CreatePositionTryFactory;
  createViewTransitions: CreateViewTransitionsFactory<PropReg>;
  registerKeyframes<M extends Record<string, RegisterableKeyframes>>(
    map: M &
      LiteralKeyMap<M> & {
        [K in Extract<keyof M, Vocab>]: VocabularyNameCollision<K & string>;
      }
  ): CoreSystemBundle<
    PropReg,
    GroupReg,
    Conds,
    Sels,
    Vocab | (keyof M & string)
  >;
  registerPositionTry<M extends Record<string, RegisterablePositionTries>>(
    map: M &
      LiteralKeyMap<M> & {
        [K in Extract<keyof M, Vocab>]: VocabularyNameCollision<K & string>;
      }
  ): CoreSystemBundle<
    PropReg,
    GroupReg,
    Conds,
    Sels,
    Vocab | (keyof M & string)
  >;
  registerViewTransitions<
    M extends Record<string, RegisterableViewTransitions>,
  >(
    map: M &
      LiteralKeyMap<M> & {
        [K in Extract<keyof M, Vocab>]: VocabularyNameCollision<K & string>;
      }
  ): CoreSystemBundle<
    PropReg,
    GroupReg,
    Conds,
    Sels,
    Vocab | (keyof M & string)
  >;
  registerGlobalStyles<M extends Record<string, RegisterableGlobalStyles>>(
    map: M &
      LiteralKeyMap<M> & {
        [K in Extract<keyof M, Vocab>]: VocabularyNameCollision<K & string>;
      }
  ): CoreSystemBundle<
    PropReg,
    GroupReg,
    Conds,
    Sels,
    Vocab | (keyof M & string)
  >;
  seal(): SealedCoreSystemInstance<PropReg, GroupReg, Conds, Sels, Vocab>;
}

export type LibraryBundleFor<S> = LibraryBundle<VocabularyOf<S>>;

const snapshotTransformBySource = new WeakMap<TransformFn, TransformFn>();
const snapshotTransforms = new WeakSet<TransformFn>();

function snapshotTransform(source: TransformFn): TransformFn {
  if (snapshotTransforms.has(source)) return source;
  const cached = snapshotTransformBySource.get(source);
  if (cached) return cached;

  const wrapper: TransformFn = (value, property, props) =>
    source(value, property, props);
  Object.defineProperty(wrapper, 'name', { value: source.name });
  linkAuthoredCallable(wrapper, source);
  const sourceText = source.toString();
  Object.defineProperty(wrapper, 'toString', {
    value: () => sourceText,
  });
  const named = source as Partial<NamedTransform>;
  if (named.transformName !== undefined) {
    Object.defineProperty(wrapper, 'transformName', {
      value: named.transformName,
      enumerable: true,
    });
  }
  if (named.transformSource !== undefined) {
    Object.defineProperty(wrapper, 'transformSource', {
      value: named.transformSource,
      enumerable: true,
    });
  }
  Object.freeze(wrapper);
  snapshotTransformBySource.set(source, wrapper);
  snapshotTransforms.add(wrapper);
  return wrapper;
}

export interface LibraryBundle<Vocab extends string = never> {
  system: IncludableSystem;
  theme?: unknown;
  tokens?: unknown;
  readonly __vocabulary?: Vocab;
}

export function isLibraryBundle(value: unknown): value is LibraryBundle {
  const system = (value as { system?: { toConfig?: unknown } } | null)?.system;
  return Boolean(system) && typeof system?.toConfig === 'function';
}

declare const EXTEND_SOURCE_BRAND: unique symbol;

declare class SourceOrigin {
  private readonly __animusSourceOrigin: void;
}

export interface ExtendSource<
  PropReg extends Record<string, SystemProp>,
  GroupReg extends Record<string, (keyof PropReg)[]>,
  Conds extends string = never,
  Sels extends string = never,
  Vocab extends string = never,
>
  extends SourceOrigin, RegistryBrand<Conds, Sels> {
  readonly [EXTEND_SOURCE_BRAND]: {
    readonly props: PropReg;
    readonly groups: GroupReg;
    readonly conditions: Conds;
    readonly selectors: Sels;
    readonly vocabulary: Vocab;
  };
  toConfig(): SerializedConfig;
  getRegistrySnapshot?(): RegistrySnapshot;
  getVocabularyRecord?(): VocabularyRecord;
  readonly [VOCABULARY_BRAND]?: [Vocab];
}

export interface CreateSystemConfig {
  /** @deprecated Use `createSystem().extend(source)`, which merges the source's registries. */
  includes?: readonly IncludableSystem[];
}

export declare const STAGE_BRAND: unique symbol;

export type RootFactory = (
  props: Record<string, SystemProp>,
  groups: Record<string, string[]>
) => object;

const defaultMintCoreRoot: RootFactory = (props, groups) =>
  new AnimusCore(props, groups);

export type SystemBuilderStage = 'inherit' | 'extend';

export type PropGroup<Name extends string, Props> = Record<
  Name,
  (keyof Props)[]
>;

function orderedPropertiesEqual(
  existing: Prop['properties'],
  incoming: Prop['properties']
): boolean {
  if (existing === incoming) {
    return true;
  }

  if (!existing || !incoming || existing.length !== incoming.length) {
    return false;
  }

  return existing.every((property, index) => property === incoming[index]);
}

function scalesEqual(
  existing: Prop['scale'],
  incoming: Prop['scale']
): boolean {
  if (existing === incoming) return true;
  if (!existing || !incoming || typeof existing !== typeof incoming) {
    return false;
  }
  if (typeof existing === 'string' || typeof incoming === 'string') {
    return false;
  }
  if (Array.isArray(existing) || Array.isArray(incoming)) {
    return (
      Array.isArray(existing) &&
      Array.isArray(incoming) &&
      existing.length === incoming.length &&
      existing.every((value, index) => value === incoming[index])
    );
  }
  const existingMap = existing as Record<string, string | number>;
  const incomingMap = incoming as Record<string, string | number>;
  const existingKeys = Object.keys(existingMap).sort();
  const incomingKeys = Object.keys(incomingMap).sort();
  return (
    orderedMembersEqual(existingKeys, incomingKeys) &&
    existingKeys.every((key) => existingMap[key] === incomingMap[key])
  );
}

function arePropDefinitionsEqual(
  existing: SystemProp,
  incoming: SystemProp,
  structuralScale = false
): boolean {
  if (isDeclarationProp(existing) || isDeclarationProp(incoming)) {
    return (
      isDeclarationProp(existing) &&
      isDeclarationProp(incoming) &&
      existing.scale === incoming.scale &&
      orderedMembersEqual(existing.members, incoming.members)
    );
  }
  return (
    existing.property === incoming.property &&
    orderedPropertiesEqual(existing.properties, incoming.properties) &&
    (structuralScale
      ? scalesEqual(existing.scale, incoming.scale)
      : existing.scale === incoming.scale) &&
    existing.negative === incoming.negative &&
    existing.strict === incoming.strict &&
    existing.currentVar === incoming.currentVar &&
    areTransformsEqual(existing.transform, incoming.transform)
  );
}

function orderedMembersEqual(
  existing: readonly string[],
  incoming: readonly string[]
): boolean {
  return (
    existing.length === incoming.length &&
    existing.every((member, index) => member === incoming[index])
  );
}

function describePropDefinition(entry: SystemProp): string {
  return isDeclarationProp(entry)
    ? `kind="declarations", scale="${entry.scale}", members="${entry.members.join(',')}"`
    : `property="${entry.property}", scale="${String(entry.scale)}"`;
}

function divergentPropError(
  key: string,
  existing: SystemProp,
  incoming: SystemProp,
  existingOrigin: string,
  incomingOrigin: string
): Error {
  return new Error(
    `Prop "${key}" already registered with a different definition. ` +
      `Existing (${existingOrigin}): ${describePropDefinition(existing)}. ` +
      `Incoming (${incomingOrigin}): ${describePropDefinition(incoming)}.`
  );
}

function normalizePropConfig<Conf extends Record<string, SystemProp>>(
  config: Conf
): Conf {
  const normalized: Record<string, SystemProp> = {};
  for (const [key, entry] of Object.entries(config)) {
    normalized[key] = isDeclarationProp(entry)
      ? validateDeclarationProp(key, entry)
      : entry;
  }
  return normalized as Conf;
}

export class CoreSystemBuilder<
  PropReg extends Record<string, SystemProp> = {},
  GroupReg extends Record<string, (keyof PropReg)[]> = {},
  Conds extends string = never,
  Sels extends string = never,
  Stage extends SystemBuilderStage = 'inherit',
  Vocab extends string = never,
> {
  declare readonly [STAGE_BRAND]?: Stage;

  protected static defaultMintRoot: RootFactory = defaultMintCoreRoot;

  static createFromConfig(config?: CreateSystemConfig): CoreSystemBuilder {
    const includes = config?.includes ?? [];
    const witnesses: VocabularyLegacyVerbEntry[] = [];
    includes.forEach((source, index) => {
      const witness = legacyVerbWitness(source, 'includes', index + 1);
      if (witness) witnesses.push(witness);
    });
    return new this(
      undefined,
      undefined,
      undefined,
      includes,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      witnesses
    );
  }

  #propRegistry: PropReg;
  #groupRegistry: GroupReg;
  #selectorRegistry: SelectorAliasMap;
  #includesRegistry: readonly IncludableSystem[];
  #conditionRegistry: ConditionAliasMap;
  #extendProvenance: ReadonlyMap<string, number>;
  #extendCount: number;
  #vocabularyRegistry: readonly VocabularyEntryState[];
  #vocabularyCollisions: readonly VocabularyCollisionEntry[];
  #legacyVerbWitnesses: readonly VocabularyLegacyVerbEntry[];
  #mintRoot: RootFactory;

  constructor(
    propRegistry?: PropReg,
    groupRegistry?: GroupReg,
    selectorRegistry?: SelectorAliasMap,
    includesRegistry?: readonly IncludableSystem[],
    conditionRegistry?: ConditionAliasMap,
    extendProvenance?: ReadonlyMap<string, number>,
    extendCount?: number,
    vocabularyRegistry?: readonly VocabularyEntryState[],
    vocabularyCollisions?: readonly VocabularyCollisionEntry[],
    legacyVerbWitnesses?: readonly VocabularyLegacyVerbEntry[],
    mintRoot?: RootFactory
  ) {
    this.#propRegistry = propRegistry || ({} as PropReg);
    this.#groupRegistry = groupRegistry || ({} as GroupReg);
    this.#selectorRegistry = selectorRegistry || { ...BUILT_IN_SELECTORS };
    this.#includesRegistry = includesRegistry || [];
    this.#conditionRegistry = conditionRegistry || { ...BUILT_IN_CONDITIONS };
    this.#extendProvenance = extendProvenance || new Map();
    this.#extendCount = extendCount || 0;
    this.#vocabularyRegistry = vocabularyRegistry || [];
    this.#vocabularyCollisions = vocabularyCollisions || [];
    this.#legacyVerbWitnesses = legacyVerbWitnesses || [];
    this.#mintRoot =
      mintRoot ??
      (new.target as typeof CoreSystemBuilder).defaultMintRoot ??
      defaultMintCoreRoot;
  }

  #clone<
    NextPropReg extends Record<string, SystemProp>,
    NextGroupReg extends Record<string, (keyof NextPropReg)[]>,
    NextConds extends string,
    NextSels extends string,
    NextStage extends SystemBuilderStage,
    NextVocab extends string,
  >(
    propRegistry: NextPropReg,
    groupRegistry: NextGroupReg,
    selectorRegistry: SelectorAliasMap,
    includesRegistry: readonly IncludableSystem[],
    conditionRegistry: ConditionAliasMap,
    extendProvenance: ReadonlyMap<string, number>,
    extendCount: number,
    vocabularyRegistry: readonly VocabularyEntryState[],
    vocabularyCollisions: readonly VocabularyCollisionEntry[],
    legacyVerbWitnesses: readonly VocabularyLegacyVerbEntry[]
  ): CoreSystemBuilder<
    NextPropReg,
    NextGroupReg,
    NextConds,
    NextSels,
    NextStage,
    NextVocab
  > {
    const Ctor = this.constructor as typeof CoreSystemBuilder;
    return new Ctor(
      propRegistry,
      groupRegistry,
      selectorRegistry,
      includesRegistry,
      conditionRegistry,
      extendProvenance,
      extendCount,
      vocabularyRegistry,
      vocabularyCollisions,
      legacyVerbWitnesses,
      this.#mintRoot
    ) as unknown as CoreSystemBuilder<
      NextPropReg,
      NextGroupReg,
      NextConds,
      NextSels,
      NextStage,
      NextVocab
    >;
  }

  #originOf(provenanceKey: string): string {
    const index = this.#extendProvenance.get(provenanceKey);
    return index === undefined ? 'builder state' : `extended source #${index}`;
  }

  /** @deprecated Use `extend(source)`, which merges the source's registries. */
  from<
    SrcProps extends Record<string, SystemProp>,
    SrcGroups extends Record<string, (keyof SrcProps)[]>,
    SrcConds extends string = never,
    SrcSels extends string = never,
  >(
    this: CoreSystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
    source:
      | CoreSystemInstance<SrcProps, SrcGroups, SrcConds, SrcSels, string>
      | {
          system: CoreSystemInstance<
            SrcProps,
            SrcGroups,
            SrcConds,
            SrcSels,
            string
          >;
          theme?: unknown;
          tokens?: unknown;
        }
  ): CoreSystemBuilder<
    PropReg & SrcProps,
    GroupReg & SrcGroups,
    Conds | SrcConds,
    Sels | SrcSels,
    'inherit',
    Vocab
  >;
  /** @deprecated Use `extend(source)`. */
  from(
    this: CoreSystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
    source: LibraryBundle<string>
  ): CoreSystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>;
  from(
    this: CoreSystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
    source: IncludableSystem | { system?: unknown; tokens?: unknown }
  ): CoreSystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab> {
    const instance = isLibraryBundle(source)
      ? source.system
      : (source as IncludableSystem);
    const fromCount = this.#legacyVerbWitnesses.filter(
      (entry) => entry.verb === 'from'
    ).length;
    const witness = legacyVerbWitness(instance, 'from', fromCount + 1);
    return this.#clone<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>(
      this.#propRegistry,
      this.#groupRegistry,
      this.#selectorRegistry,
      [...this.#includesRegistry, instance],
      this.#conditionRegistry,
      this.#extendProvenance,
      this.#extendCount,
      this.#vocabularyRegistry,
      this.#vocabularyCollisions,
      witness
        ? [...this.#legacyVerbWitnesses, witness]
        : this.#legacyVerbWitnesses
    );
  }

  extend<
    SrcProps extends Record<string, SystemProp>,
    SrcGroups extends Record<string, (keyof SrcProps)[]>,
    SrcConds extends string = never,
    SrcSels extends string = never,
    SrcVocab extends string = never,
  >(
    this: CoreSystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
    source:
      | ExtendSource<SrcProps, SrcGroups, SrcConds, SrcSels, SrcVocab>
      | {
          system: ExtendSource<
            SrcProps,
            SrcGroups,
            SrcConds,
            SrcSels,
            SrcVocab
          >;
          theme?: unknown;
          tokens?: unknown;
        }
  ): CoreSystemBuilder<
    PropReg & SrcProps,
    GroupReg & SrcGroups,
    Conds | SrcConds,
    Sels | SrcSels,
    'inherit',
    Vocab | (string extends SrcVocab ? never : SrcVocab)
  >;
  extend<SrcVocab extends string = never>(
    this: CoreSystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
    source: LibraryBundle<SrcVocab>
  ): CoreSystemBuilder<
    PropReg,
    GroupReg,
    Conds,
    Sels,
    'inherit',
    Vocab | SrcVocab
  >;
  extend(
    this: CoreSystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
    source: IncludableSystem | { system?: unknown; theme?: unknown }
  ): CoreSystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab> {
    const instance = isLibraryBundle(source)
      ? source.system
      : (source as IncludableSystem);
    const snapshot = instance.getRegistrySnapshot?.();
    if (!snapshot) {
      throw new Error(
        'extend: source system carries no registry snapshot — it was built ' +
          'by an older @animus-ui/core. Rebuild the source against this ' +
          'version (a lossy toConfig() reconstruction is never substituted).'
      );
    }

    const sourceIndex = this.#extendCount + 1;
    const incomingOrigin = `extended source #${sourceIndex}`;
    const provenance = new Map(this.#extendProvenance);

    const groupsByName = this.#groupRegistry as Record<
      string,
      readonly string[]
    >;
    const nextProps: Record<string, SystemProp> = { ...this.#propRegistry };
    for (const [name, incoming] of Object.entries(snapshot.props)) {
      if (name in groupsByName && !groupsByName[name].includes(name)) {
        throw new Error(
          `extend: prop "${name}" (${incomingOrigin}) collides with an ` +
            `existing group name (${this.#originOf(`group:${name}`)}). ` +
            `Group names and prop names must be disjoint.`
        );
      }
      const existing = nextProps[name];
      if (!existing) {
        nextProps[name] = incoming;
        provenance.set(`prop:${name}`, sourceIndex);
      } else if (!arePropDefinitionsEqual(existing, incoming, true)) {
        throw divergentPropError(
          name,
          existing,
          incoming,
          this.#originOf(`prop:${name}`),
          incomingOrigin
        );
      }
    }

    const nextGroups: Record<string, readonly string[]> = {
      ...(this.#groupRegistry as Record<string, readonly string[]>),
    };
    for (const [name, incoming] of Object.entries(snapshot.groups)) {
      const existing = nextGroups[name];
      if (!existing) {
        if (name in nextProps && !incoming.includes(name)) {
          throw new Error(
            `extend: group name "${name}" (${incomingOrigin}) collides with ` +
              `an existing prop name (${this.#originOf(`prop:${name}`)}). ` +
              `Group names and prop names must be disjoint.`
          );
        }
        nextGroups[name] = [...incoming];
        provenance.set(`group:${name}`, sourceIndex);
      } else if (!orderedMembersEqual(existing, incoming)) {
        throw new Error(
          `extend: group "${name}" already registered with different ` +
            `membership. ` +
            `Existing (${this.#originOf(`group:${name}`)}): [${existing.join(', ')}]. ` +
            `Incoming (${incomingOrigin}): [${incoming.join(', ')}].`
        );
      }
    }

    const selectorOverrides: SelectorAliasMap = {};
    const newSelectors: Record<string, string> = {};
    for (const [name, incoming] of Object.entries(snapshot.selectors)) {
      const builtIn = BUILT_IN_SELECTORS[name];
      if (builtIn && builtIn.selector === incoming.selector) {
        continue;
      }
      if (name in this.#conditionRegistry) {
        throw new Error(
          `extend: selector alias "${name}" (${incomingOrigin}) is already ` +
            `registered as a condition alias ` +
            `(${this.#originOf(`condition:${name}`)}); a name resolves ` +
            `through exactly one registry. Pick a distinct name.`
        );
      }
      const existing = this.#selectorRegistry[name];
      if (!existing) {
        newSelectors[name] = incoming.selector;
        provenance.set(`selector:${name}`, sourceIndex);
      } else if (existing.selector !== incoming.selector) {
        const existingIndex = provenance.get(`selector:${name}`);
        if (existingIndex === undefined) {
          selectorOverrides[name] = {
            selector: incoming.selector,
            order: existing.order,
          };
          provenance.set(`selector:${name}`, sourceIndex);
        } else {
          throw new Error(
            `extend: selector alias "${name}" already registered with a ` +
              `different selector. ` +
              `Existing (extended source #${existingIndex}): "${existing.selector}". ` +
              `Incoming (${incomingOrigin}): "${incoming.selector}".`
          );
        }
      }
    }
    const nextSelectors = mergeSelectors(
      { ...this.#selectorRegistry, ...selectorOverrides },
      newSelectors
    );

    const conditionOverrides: ConditionAliasMap = {};
    const newConditions: Record<string, string> = {};
    for (const [name, incoming] of Object.entries(snapshot.conditions)) {
      const builtIn = BUILT_IN_CONDITIONS[name];
      if (builtIn && builtIn.value === incoming.value) {
        continue;
      }
      if (name in nextSelectors) {
        throw new Error(
          `extend: condition alias "${name}" (${incomingOrigin}) is already ` +
            `registered as a selector alias ` +
            `(${this.#originOf(`selector:${name}`)}); a name resolves ` +
            `through exactly one registry. Pick a distinct name.`
        );
      }
      const existing = this.#conditionRegistry[name];
      if (!existing) {
        newConditions[name] = incoming.value;
        provenance.set(`condition:${name}`, sourceIndex);
      } else if (existing.value !== incoming.value) {
        const existingIndex = provenance.get(`condition:${name}`);
        if (existingIndex === undefined) {
          conditionOverrides[name] = {
            value: incoming.value,
            order: existing.order,
            kind: incoming.kind,
          };
          provenance.set(`condition:${name}`, sourceIndex);
        } else {
          throw new Error(
            `extend: condition alias "${name}" already registered with a ` +
              `different condition. ` +
              `Existing (extended source #${existingIndex}): "${existing.value}". ` +
              `Incoming (${incomingOrigin}): "${incoming.value}".`
          );
        }
      }
    }
    const nextConditions = mergeConditions(
      { ...this.#conditionRegistry, ...conditionOverrides },
      newConditions,
      new Set(Object.keys(nextSelectors))
    );

    const sourceRecord = (
      instance as { getVocabularyRecord?(): VocabularyRecord }
    ).getVocabularyRecord?.();
    if (!sourceRecord) {
      throw new Error(
        'extend: source system is not sealed (or was built by an older ' +
          '@animus-ui/core) — registered vocabulary travels only on ' +
          'sealed instances. Call seal() on the source bundle and export ' +
          'the sealed instance.'
      );
    }
    let nextVocabulary = this.#vocabularyRegistry;
    let nextVocabularyCollisions = this.#vocabularyCollisions;
    const inheritedEntries: VocabularyEntryInput[] = [
      ...sourceRecord.keyframes.map((entry) => ({
        kind: 'keyframes' as const,
        name: entry.name,
        frames: entry.frames,
      })),
      ...(sourceRecord.positionTries ?? []).map((entry) => ({
        kind: 'positionTry' as const,
        name: entry.name,
        tries: entry.tries,
      })),
      ...(sourceRecord.viewTransitions ?? []).map((entry) => ({
        kind: 'viewTransitions' as const,
        name: entry.name,
        transitions: entry.transitions,
      })),
      ...sourceRecord.globalStyles.map((entry) => ({
        kind: 'globalStyles' as const,
        name: entry.name,
        styles: entry.styles,
        ...(entry.fontFaces ? { fontFaces: entry.fontFaces } : {}),
        ...(entry.unlayered ? { unlayered: true as const } : {}),
      })),
    ];
    if (inheritedEntries.length > 0) {
      const merged = mergeVocabularyEntries(
        this.#vocabularyRegistry,
        this.#vocabularyCollisions,
        inheritedEntries,
        incomingOrigin
      );
      nextVocabulary = merged.entries;
      nextVocabularyCollisions = merged.collisions;
    }

    return this.#clone<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>(
      nextProps as PropReg,
      nextGroups as GroupReg,
      nextSelectors,
      [...this.#includesRegistry, instance],
      nextConditions,
      provenance,
      sourceIndex,
      nextVocabulary,
      nextVocabularyCollisions,
      this.#legacyVerbWitnesses
    );
  }

  addSelectors<S extends Record<`_${string}`, string>>(
    selectors: S & {
      [K in keyof S]: K extends `_${string}`
        ? K extends BuiltInConditionAlias | NarrowedAliases<Conds>
          ? ReservedByConditionRegistry<K>
          : S[K]
        : UnprefixedSelectorAlias<`${K & (string | number)}`>;
    }
  ): CoreSystemBuilder<
    PropReg,
    GroupReg,
    Conds,
    Sels | NarrowedAliases<Extract<keyof S, string>>,
    'extend',
    Vocab
  > {
    for (const name of Object.keys(selectors)) {
      if (name in this.#conditionRegistry) {
        throw new Error(
          `addSelectors: "${name}" is already registered as a condition alias; ` +
            'a name resolves through exactly one registry. Pick a distinct name.'
        );
      }
    }
    const merged = mergeSelectors(this.#selectorRegistry, selectors);
    return this.#clone<
      PropReg,
      GroupReg,
      Conds,
      Sels | NarrowedAliases<Extract<keyof S, string>>,
      'extend',
      Vocab
    >(
      this.#propRegistry,
      this.#groupRegistry,
      merged,
      this.#includesRegistry,
      this.#conditionRegistry,
      this.#extendProvenance,
      this.#extendCount,
      this.#vocabularyRegistry,
      this.#vocabularyCollisions,
      this.#legacyVerbWitnesses
    );
  }

  addConditions<C extends Record<`_${string}`, AtRuleValue>>(
    conditions: C & {
      [K in keyof C]: K extends `_${string}`
        ? K extends BuiltInSelectorAlias | NarrowedAliases<Sels>
          ? ReservedBySelectorRegistry<K>
          : C[K]
        : UnprefixedConditionAlias<`${K & (string | number)}`>;
    }
  ): CoreSystemBuilder<
    PropReg,
    GroupReg,
    Conds | NarrowedAliases<Extract<keyof C, string>>,
    Sels,
    'extend',
    Vocab
  > {
    const merged = mergeConditions(
      this.#conditionRegistry,
      conditions,
      new Set(Object.keys(this.#selectorRegistry))
    );
    return this.#clone<
      PropReg,
      GroupReg,
      Conds | NarrowedAliases<Extract<keyof C, string>>,
      Sels,
      'extend',
      Vocab
    >(
      this.#propRegistry,
      this.#groupRegistry,
      this.#selectorRegistry,
      this.#includesRegistry,
      merged,
      this.#extendProvenance,
      this.#extendCount,
      this.#vocabularyRegistry,
      this.#vocabularyCollisions,
      this.#legacyVerbWitnesses
    );
  }

  addGroup<Name extends string, Conf extends Record<string, SystemProp>>(
    name: Name extends keyof PropReg ? never : Name,
    authored: Conf
  ): CoreSystemBuilder<
    PropReg & Conf,
    GroupReg & PropGroup<Name, { [Prop in keyof Conf]: true }>,
    Conds,
    Sels,
    'extend',
    Vocab
  > {
    if (name in this.#propRegistry) {
      throw new Error(
        `Group name "${name}" collides with an existing prop name. ` +
          `Group names and prop names must be disjoint.`
      );
    }
    const config = normalizePropConfig(authored);

    for (const key of Object.keys(config)) {
      if (key in this.#propRegistry) {
        const existing = (this.#propRegistry as Record<string, SystemProp>)[
          key
        ];
        const incoming = config[key];
        const viaExtend = this.#extendProvenance.has(`prop:${key}`);
        if (!arePropDefinitionsEqual(existing, incoming, viaExtend)) {
          if (this.#extendProvenance.has(`prop:${key}`)) {
            throw divergentPropError(
              key,
              existing,
              incoming,
              this.#originOf(`prop:${key}`),
              'builder state'
            );
          }
          throw new Error(
            `Prop "${key}" already registered with a different definition. ` +
              `Existing: ${describePropDefinition(existing)}. ` +
              `Incoming: ${describePropDefinition(incoming)}.`
          );
        }
      }
    }

    const nextProps = { ...this.#propRegistry, ...config };
    const newGroup = {
      [name]: Object.keys(config),
    } as PropGroup<Name, { [Prop in keyof Conf]: true }>;
    const nextGroups = { ...this.#groupRegistry, ...newGroup };

    return this.#clone<
      PropReg & Conf,
      GroupReg & PropGroup<Name, { [Prop in keyof Conf]: true }>,
      Conds,
      Sels,
      'extend',
      Vocab
    >(
      nextProps,
      nextGroups,
      this.#selectorRegistry,
      this.#includesRegistry,
      this.#conditionRegistry,
      this.#extendProvenance,
      this.#extendCount,
      this.#vocabularyRegistry,
      this.#vocabularyCollisions,
      this.#legacyVerbWitnesses
    );
  }

  addProps<
    Conf extends Record<string, SystemProp> &
      Partial<Record<Extract<keyof GroupReg, string>, never>>,
  >(
    authored: Conf
  ): CoreSystemBuilder<PropReg & Conf, GroupReg, Conds, Sels, 'extend', Vocab> {
    for (const key of Object.keys(authored)) {
      if (key in this.#groupRegistry) {
        throw new Error(
          `Prop name "${key}" collides with an existing group name. ` +
            `Group names and prop names must be disjoint.`
        );
      }
    }
    const config = normalizePropConfig(authored);

    for (const key of Object.keys(config)) {
      if (key in this.#propRegistry) {
        const existing = (this.#propRegistry as Record<string, SystemProp>)[
          key
        ];
        const incoming = (config as Record<string, SystemProp>)[key];
        const viaExtend = this.#extendProvenance.has(`prop:${key}`);
        if (!arePropDefinitionsEqual(existing, incoming, viaExtend)) {
          if (this.#extendProvenance.has(`prop:${key}`)) {
            throw divergentPropError(
              key,
              existing,
              incoming,
              this.#originOf(`prop:${key}`),
              'builder state'
            );
          }
          throw new Error(
            `Prop "${key}" already registered with a different definition.`
          );
        }
      }
    }

    const nextProps = { ...this.#propRegistry, ...config };
    return this.#clone<PropReg & Conf, GroupReg, Conds, Sels, 'extend', Vocab>(
      nextProps,
      this.#groupRegistry,
      this.#selectorRegistry,
      this.#includesRegistry,
      this.#conditionRegistry,
      this.#extendProvenance,
      this.#extendCount,
      this.#vocabularyRegistry,
      this.#vocabularyCollisions,
      this.#legacyVerbWitnesses
    );
  }

  build(): CoreSystemBundle<PropReg, GroupReg, Conds, Sels, Vocab> {
    const propSource = Object.fromEntries(
      Object.entries(this.#propRegistry).map(([key, entry]) => [
        key,
        { ...entry },
      ])
    ) as PropReg;
    const groupSource = Object.fromEntries(
      Object.entries(this.#groupRegistry).map(([key, members]) => [
        key,
        [...(members as readonly string[])],
      ])
    ) as GroupReg;
    const snapshot = createRegistrySnapshot(
      this.#propRegistry,
      this.#groupRegistry as Record<string, readonly string[]>,
      this.#selectorRegistry,
      this.#conditionRegistry
    );

    const mintInstance = (): CoreSystemInstance<
      PropReg,
      GroupReg,
      Conds,
      Sels,
      never
    > => {
      const root = this.#mintRoot(
        Object.fromEntries(
          Object.entries(propSource).map(([key, entry]) => [key, { ...entry }])
        ),
        Object.fromEntries(
          Object.entries(groupSource).map(([key, members]) => [
            key,
            [...(members as readonly string[])],
          ])
        )
      );

      const instance = Object.assign(root, {
        toConfig: (): SerializedConfig => {
          return serializeInstance(
            snapshot.props,
            snapshot.groups,
            snapshot.selectors,
            snapshot.conditions
          );
        },
      }) as CoreSystemInstance<PropReg, GroupReg, Conds, Sels, never>;

      Object.defineProperty(instance, 'getRegistrySnapshot', {
        value: (): RegistrySnapshot => snapshot,
        enumerable: false,
      });

      return instance;
    };

    const system = mintInstance();
    const legacyVerbWitnessRecord = this.#legacyVerbWitnesses;

    const createGlobalStyles = ((
      styles: GlobalStyleMap | readonly FontFace[],
      options?: { fontFaces?: readonly FontFace[]; unlayered?: boolean }
    ): GlobalStyleBlock => {
      const [map, fontFaces] = Array.isArray(styles)
        ? [{}, styles as readonly FontFace[]]
        : [styles as GlobalStyleMap, options?.fontFaces];
      return {
        __brand: 'GlobalStyleBlock' as const,
        styles: map,
        ...(fontFaces?.length ? { fontFaces: [...fontFaces] } : {}),
        ...(options?.unlayered ? { unlayered: true as const } : {}),
      };
    }) as GlobalStylesFactory<PropReg>;

    const createKeyframes = ((frames: Record<string, KeyframeFrameMap>) =>
      keyframesImpl(frames)) as CreateKeyframesFactory<PropReg>;
    const createPositionTry: CreatePositionTryFactory = positionTriesImpl;
    const createViewTransitions = ((
      transitions: Record<string, ViewTransitionSlots>
    ) =>
      viewTransitionsImpl(
        transitions
      )) as CreateViewTransitionsFactory<PropReg>;

    const makeBundle = (
      entries: readonly VocabularyEntryState[],
      collisions: readonly VocabularyCollisionEntry[],
      localCallCount: number
    ): CoreSystemBundle<PropReg, GroupReg, Conds, Sels, Vocab> => {
      let consumedBy: 'register' | 'seal' | undefined;

      const registerEntries = (
        label: string,
        incoming: VocabularyEntryInput[]
      ): CoreSystemBundle<PropReg, GroupReg, Conds, Sels, Vocab> => {
        if (consumedBy === 'seal') {
          throw new Error(
            `${label}: this system is already sealed — registration ` +
              'happens between build() and seal().'
          );
        }
        if (consumedBy === 'register') {
          throw new Error(
            `${label}: this bundle was superseded by a later registration ` +
              'call — registration is linear; chain the calls and seal the ' +
              'final bundle.'
          );
        }
        const merged = mergeVocabularyEntries(
          entries,
          collisions,
          incoming,
          `local registration #${localCallCount + 1}`
        );
        consumedBy = 'register';
        return makeBundle(
          merged.entries,
          merged.collisions,
          localCallCount + 1
        );
      };

      const registerKeyframes = (
        map: Record<string, RegisterableKeyframes>
      ): CoreSystemBundle<PropReg, GroupReg, Conds, Sels, Vocab> => {
        const incoming = registeredPayloads<KeyframesFrameData>(
          'registerKeyframes',
          'createKeyframes',
          'Keyframes',
          '__frames',
          map
        ).map(([name, frames]): VocabularyEntryInput => ({
          kind: 'keyframes',
          name,
          frames: snapshotEntries(frames, (entry) => ({
            name: entry.name,
            frames: freezeBlocks(entry.frames ?? {}),
          })),
        }));
        return registerEntries('registerKeyframes', incoming);
      };

      const registerPositionTry = (
        map: Record<string, RegisterablePositionTries>
      ): CoreSystemBundle<PropReg, GroupReg, Conds, Sels, Vocab> => {
        const incoming = registeredPayloads<PositionTryData>(
          'registerPositionTry',
          'createPositionTry',
          'PositionTries',
          '__tries',
          map
        ).map(([name, tries]): VocabularyEntryInput => ({
          kind: 'positionTry',
          name,
          tries: snapshotEntries(tries, (entry) => ({
            name: entry.name,
            descriptors: Object.freeze({ ...entry.descriptors }),
          })),
        }));
        return registerEntries('registerPositionTry', incoming);
      };

      const registerViewTransitions = (
        map: Record<string, RegisterableViewTransitions>
      ): CoreSystemBundle<PropReg, GroupReg, Conds, Sels, Vocab> => {
        const incoming = registeredPayloads<ViewTransitionData>(
          'registerViewTransitions',
          'createViewTransitions',
          'ViewTransitions',
          '__transitions',
          map
        ).map(([name, transitions]): VocabularyEntryInput => ({
          kind: 'viewTransitions',
          name,
          transitions: snapshotEntries(transitions, (entry) => ({
            name: entry.name,
            slots: freezeBlocks(entry.slots),
          })),
        }));
        return registerEntries('registerViewTransitions', incoming);
      };

      const registerGlobalStyles = (
        map: Record<string, RegisterableGlobalStyles>
      ): CoreSystemBundle<PropReg, GroupReg, Conds, Sels, Vocab> => {
        const incoming: VocabularyEntryInput[] = [];
        for (const [name, block] of Object.entries(map)) {
          if (
            !block ||
            (block as { __brand?: unknown }).__brand !== 'GlobalStyleBlock' ||
            typeof (block as { styles?: unknown }).styles !== 'object'
          ) {
            throw new TypeError(
              `registerGlobalStyles: "${name}" is not a createGlobalStyles ` +
                'block — register the factory return value itself.'
            );
          }
          const blockValue = block as unknown as GlobalStyleBlock;
          const styles = Object.freeze(
            Object.fromEntries(
              Object.entries(blockValue.styles).map(([selector, body]) => [
                selector,
                Object.freeze({ ...body }),
              ])
            )
          ) as GlobalStyleMap;
          incoming.push({
            kind: 'globalStyles',
            name,
            styles,
            ...(blockValue.fontFaces?.length
              ? {
                  fontFaces: Object.freeze(
                    blockValue.fontFaces.map((face) =>
                      Object.freeze({ ...face })
                    )
                  ) as readonly FontFace[],
                }
              : {}),
            ...(blockValue.unlayered ? { unlayered: true as const } : {}),
          });
        }
        return registerEntries('registerGlobalStyles', incoming);
      };

      const seal = (): SealedCoreSystemInstance<
        PropReg,
        GroupReg,
        Conds,
        Sels,
        Vocab
      > => {
        if (consumedBy === 'seal') {
          throw new Error(
            'seal: this system is already sealed — seal() returns exactly ' +
              'one instance per build().'
          );
        }
        if (consumedBy === 'register') {
          throw new Error(
            'seal: this bundle was superseded by a later registration call ' +
              '— registration is linear; seal the final bundle.'
          );
        }
        assertOneBodyPerName(entries);
        const positionTries = entries
          .filter((entry) => entry.kind === 'positionTry')
          .map((entry) =>
            Object.freeze({ name: entry.name, tries: entry.tries })
          );
        const viewTransitions = entries
          .filter((entry) => entry.kind === 'viewTransitions')
          .map((entry) =>
            Object.freeze({ name: entry.name, transitions: entry.transitions })
          );
        const needsVersion2 =
          positionTries.length > 0 ||
          viewTransitions.length > 0 ||
          entries.some(
            (entry) =>
              (entry.kind === 'keyframes' && holdsFallbacks(entry.frames)) ||
              (entry.kind === 'globalStyles' && holdsFallbacks(entry.styles))
          );
        const record: VocabularyRecord = Object.freeze({
          version: needsVersion2 ? 2 : 1,
          ...(positionTries.length > 0
            ? { positionTries: Object.freeze(positionTries) }
            : {}),
          ...(viewTransitions.length > 0
            ? { viewTransitions: Object.freeze(viewTransitions) }
            : {}),
          keyframes: Object.freeze(
            entries
              .filter((entry) => entry.kind === 'keyframes')
              .map((entry) =>
                Object.freeze({ name: entry.name, frames: entry.frames })
              )
          ),
          globalStyles: Object.freeze(
            entries
              .filter((entry) => entry.kind === 'globalStyles')
              .map((entry) =>
                Object.freeze({
                  name: entry.name,
                  styles: entry.styles,
                  ...(entry.fontFaces ? { fontFaces: entry.fontFaces } : {}),
                  ...(entry.unlayered ? { unlayered: true as const } : {}),
                })
              )
          ),
          collisions: Object.freeze(
            collisions.map((entry) => Object.freeze({ ...entry }))
          ),
          legacyVerbs: Object.freeze(
            legacyVerbWitnessRecord
              .map((entry) => ({
                ...entry,
                names: entry.names.filter(
                  (name) =>
                    !entries.some(
                      (kept) =>
                        kept.name === name &&
                        definitionOf(kept) ===
                          witnessedDefinitions.get(entry)?.get(name)
                    )
                ),
              }))
              .filter((entry) => entry.names.length > 0)
              .map((entry) =>
                Object.freeze({
                  ...entry,
                  names: Object.freeze([...entry.names]),
                })
              )
          ),
        });

        const sealed = mintInstance() as SealedCoreSystemInstance<
          PropReg,
          GroupReg,
          Conds,
          Sels,
          Vocab
        >;
        Object.defineProperty(sealed, 'getVocabularyRecord', {
          value: (): VocabularyRecord => record,
          enumerable: false,
        });
        for (const member of [
          'registerKeyframes',
          'registerPositionTry',
          'registerViewTransitions',
          'registerGlobalStyles',
        ]) {
          Object.defineProperty(sealed, member, {
            value: (): never => {
              throw new Error(
                `${member}: this system is sealed — registration happens ` +
                  'between build() and seal().'
              );
            },
            enumerable: false,
          });
        }
        consumedBy = 'seal';
        return sealed;
      };

      return {
        system,
        createGlobalStyles,
        createKeyframes,
        createPositionTry,
        createViewTransitions,
        registerKeyframes,
        registerPositionTry,
        registerViewTransitions,
        registerGlobalStyles,
        seal,
      } as CoreSystemBundle<PropReg, GroupReg, Conds, Sels, Vocab>;
    };

    return makeBundle(
      this.#vocabularyRegistry.map((entry) => ({ ...entry })),
      [...this.#vocabularyCollisions],
      0
    );
  }
}

export type CoreSystemInstance<
  PropReg extends Record<string, SystemProp>,
  GroupReg extends Record<string, (keyof PropReg)[]>,
  Conds extends string = never,
  Sels extends string = never,
  Vocab extends string = string,
> = AnimusCore<PropReg, GroupReg> & {
  toConfig(): SerializedConfig;
  getRegistrySnapshot?(): RegistrySnapshot;
} & RegistryBrand<Conds, Sels> &
  ExtendSource<PropReg, GroupReg, Conds, Sels, Vocab>;

export interface SerializedConfig {
  propConfig: string;
  groupRegistry: string;
  transforms: Record<string, NamedTransform>;
  transformSources: string;
  selectorAliases: string;
  conditionAliases: string;
}

function createRegistrySnapshot(
  propRegistry: Record<string, SystemProp>,
  groupRegistry: Record<string, readonly string[]>,
  selectorRegistry: SelectorAliasMap,
  conditionRegistry: ConditionAliasMap
): RegistrySnapshot {
  const props: Record<string, SystemProp> = {};
  for (const [name, entry] of Object.entries(propRegistry)) {
    if (isDeclarationProp(entry)) {
      props[name] = Object.freeze({
        ...entry,
        members: Object.freeze([...entry.members]),
      });
      continue;
    }
    const copy: Prop = { ...entry };
    if (copy.properties) {
      copy.properties = Object.freeze([
        ...copy.properties,
      ]) as unknown as Prop['properties'];
    }
    if (copy.scale && typeof copy.scale === 'object') {
      copy.scale = Object.freeze(
        Array.isArray(copy.scale) ? [...copy.scale] : { ...copy.scale }
      ) as unknown as Prop['scale'];
    }
    if (copy.transform) {
      copy.transform = snapshotTransform(copy.transform);
    }
    props[name] = Object.freeze(copy);
  }
  const groups: Record<string, readonly string[]> = {};
  for (const [name, members] of Object.entries(groupRegistry)) {
    groups[name] = Object.freeze([...members]);
  }
  const selectors: SelectorAliasMap = {};
  for (const [name, entry] of Object.entries(selectorRegistry)) {
    selectors[name] = Object.freeze({ ...entry });
  }
  const conditions: ConditionAliasMap = {};
  for (const [name, entry] of Object.entries(conditionRegistry)) {
    conditions[name] = Object.freeze({ ...entry });
  }
  return Object.freeze({
    props: Object.freeze(props),
    groups: Object.freeze(groups),
    selectors: Object.freeze(selectors),
    conditions: Object.freeze(conditions),
  });
}

function transformDefinitionId(name: string, props: readonly string[]): string {
  const [owner] = [...props].sort();
  return `${name}@system.${owner}`;
}

function serializeInstance<
  PropReg extends Record<string, any>,
  GroupReg extends Record<string, readonly string[]>,
>(
  propRegistry: PropReg,
  groupRegistry: GroupReg,
  selectorRegistry: SelectorAliasMap,
  conditionRegistry: ConditionAliasMap
): SerializedConfig {
  const serialized: Record<string, SerializedPropEntry> = {};
  const definitions = new Map<TransformFn, { name: string; props: string[] }>();

  for (const [propName, entry] of Object.entries(propRegistry)) {
    if (isDeclarationProp(entry)) {
      serialized[propName] = {
        kind: 'declarations',
        scale: entry.scale,
        members: [...entry.members],
      };
      continue;
    }
    const s: SerializedValuePropEntry = { property: (entry as any).property };

    if ((entry as any).properties && (entry as any).properties.length > 0) {
      s.properties = [...(entry as any).properties];
    }

    const scale = (entry as any).scale;
    if (typeof scale === 'string') {
      s.scale = scale;
    } else if (scale && typeof scale === 'object') {
      s.scale = scale;
    }

    if ((entry as any).negative) {
      s.negative = true;
    }

    if (s.scale !== undefined && (entry as any).strict !== false) {
      s.strict = true;
    }

    if ((entry as any).transform) {
      const fn: TransformFn = (entry as any).transform;
      const name = (fn as Partial<NamedTransform>).transformName ?? fn.name;
      if (name) {
        s.transform = name;
        const definition = definitions.get(fn);
        if (definition) definition.props.push(propName);
        else definitions.set(fn, { name, props: [propName] });
      }
    }

    if ((entry as any).currentVar) {
      s.currentVar = (entry as any).currentVar;
    }

    serialized[propName] = s;
  }

  const { selectors } = serializeSelectorMap(selectorRegistry);
  const conditions = serializeConditionMap(conditionRegistry);

  const transforms: Record<string, NamedTransform> = {};
  const transformSources: Record<string, string> = {};
  for (const [fn, { name, props }] of definitions) {
    const id = transformDefinitionId(name, props);
    for (const propName of props) {
      (serialized[propName] as SerializedValuePropEntry).transformId = id;
    }
    transforms[id] = fn as NamedTransform;
    const source = (fn as Partial<NamedTransform>).transformSource;
    if (source !== undefined) transformSources[id] = source;
  }

  return {
    propConfig: JSON.stringify(serialized),
    groupRegistry: JSON.stringify(groupRegistry),
    transforms,
    transformSources: JSON.stringify(transformSources),
    selectorAliases: JSON.stringify(selectors),
    conditionAliases: JSON.stringify(conditions),
  };
}

export function createCoreSystem(
  config?: CreateSystemConfig
): CoreSystemBuilder {
  return CoreSystemBuilder.createFromConfig(config);
}
