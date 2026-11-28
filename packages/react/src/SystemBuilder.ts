import {
  CoreSystemBuilder,
  type AtRuleValue,
  type BuiltInConditionAlias,
  type BuiltInSelectorAlias,
  type CreateKeyframesFactory,
  type CreatePositionTryFactory,
  type CreateViewTransitionsFactory,
  type ExtendSource,
  type GlobalStylesFactory,
  type LibraryBundle,
  type NarrowedAliases,
  type PropGroup,
  type RegisterableGlobalStyles,
  type RegisterableKeyframes,
  type RegisterablePositionTries,
  type RegisterableViewTransitions,
  type RegistryBrand,
  type RegistrySnapshot,
  type ReservedByConditionRegistry,
  type ReservedBySelectorRegistry,
  type SerializedConfig,
  type SystemBuilderStage,
  type SystemProp,
  type UnprefixedConditionAlias,
  type UnprefixedSelectorAlias,
  type VocabularyNameCollision,
  type VocabularyRecord,
} from '@animus-ui/core';
import {
  type CreateSystemConfig,
  type LiteralKeyMap,
  type RootFactory,
  type STAGE_BRAND,
  type VOCABULARY_BRAND,
} from '@animus-ui/core/binding';

import { Animus } from './Animus';

const mintReactRoot: RootFactory = (props, groups) => new Animus(props, groups);

class ReactSystemBuilderRuntime extends CoreSystemBuilder {
  protected static override defaultMintRoot: RootFactory = mintReactRoot;

  static create(config?: CreateSystemConfig): SystemBuilder {
    const created: unknown = this.createFromConfig(config);
    return created as SystemBuilder;
  }
}

export type SystemInstance<
  PropReg extends Record<string, SystemProp>,
  GroupReg extends Record<string, (keyof PropReg)[]>,
  Conds extends string = never,
  Sels extends string = never,
  Vocab extends string = string,
> = Animus<PropReg, GroupReg> & {
  toConfig(): SerializedConfig;
  getRegistrySnapshot?(): RegistrySnapshot;
} & RegistryBrand<Conds, Sels> &
  ExtendSource<PropReg, GroupReg, Conds, Sels, Vocab>;

export type SealedSystemInstance<
  PropReg extends Record<string, SystemProp>,
  GroupReg extends Record<string, (keyof PropReg)[]>,
  Conds extends string = never,
  Sels extends string = never,
  Vocab extends string = never,
> = SystemInstance<PropReg, GroupReg, Conds, Sels, Vocab> & {
  getVocabularyRecord(): VocabularyRecord;
  readonly [VOCABULARY_BRAND]?: [Vocab];
};

export interface SystemBundle<
  PropReg extends Record<string, SystemProp>,
  GroupReg extends Record<string, (keyof PropReg)[]>,
  Conds extends string = never,
  Sels extends string = never,
  Vocab extends string = never,
> {
  system: SystemInstance<PropReg, GroupReg, Conds, Sels, never>;
  createGlobalStyles: GlobalStylesFactory<PropReg>;
  createKeyframes: CreateKeyframesFactory<PropReg>;
  createPositionTry: CreatePositionTryFactory;
  createViewTransitions: CreateViewTransitionsFactory<PropReg>;
  registerKeyframes<M extends Record<string, RegisterableKeyframes>>(
    map: M &
      LiteralKeyMap<M> & {
        [K in Extract<keyof M, Vocab>]: VocabularyNameCollision<K & string>;
      }
  ): SystemBundle<PropReg, GroupReg, Conds, Sels, Vocab | (keyof M & string)>;
  registerPositionTry<M extends Record<string, RegisterablePositionTries>>(
    map: M &
      LiteralKeyMap<M> & {
        [K in Extract<keyof M, Vocab>]: VocabularyNameCollision<K & string>;
      }
  ): SystemBundle<PropReg, GroupReg, Conds, Sels, Vocab | (keyof M & string)>;
  registerViewTransitions<
    M extends Record<string, RegisterableViewTransitions>,
  >(
    map: M &
      LiteralKeyMap<M> & {
        [K in Extract<keyof M, Vocab>]: VocabularyNameCollision<K & string>;
      }
  ): SystemBundle<PropReg, GroupReg, Conds, Sels, Vocab | (keyof M & string)>;
  registerGlobalStyles<M extends Record<string, RegisterableGlobalStyles>>(
    map: M &
      LiteralKeyMap<M> & {
        [K in Extract<keyof M, Vocab>]: VocabularyNameCollision<K & string>;
      }
  ): SystemBundle<PropReg, GroupReg, Conds, Sels, Vocab | (keyof M & string)>;
  seal(): SealedSystemInstance<PropReg, GroupReg, Conds, Sels, Vocab>;
}

export interface SystemBuilder<
  PropReg extends Record<string, SystemProp> = {},
  GroupReg extends Record<string, (keyof PropReg)[]> = {},
  Conds extends string = never,
  Sels extends string = never,
  Stage extends SystemBuilderStage = 'inherit',
  Vocab extends string = never,
> {
  readonly [STAGE_BRAND]?: Stage;

  /** @deprecated Use `extend(source)`, which merges the source's registries. */
  from<
    SrcProps extends Record<string, SystemProp>,
    SrcGroups extends Record<string, (keyof SrcProps)[]>,
    SrcConds extends string = never,
    SrcSels extends string = never,
  >(
    this: SystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
    source:
      | SystemInstance<SrcProps, SrcGroups, SrcConds, SrcSels, string>
      | {
          system: SystemInstance<
            SrcProps,
            SrcGroups,
            SrcConds,
            SrcSels,
            string
          >;
          theme?: unknown;
          tokens?: unknown;
        }
  ): SystemBuilder<
    PropReg & SrcProps,
    GroupReg & SrcGroups,
    Conds | SrcConds,
    Sels | SrcSels,
    'inherit',
    Vocab
  >;
  /** @deprecated Use `extend(source)`. */
  from(
    this: SystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
    source: LibraryBundle<string>
  ): SystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>;

  extend<
    SrcProps extends Record<string, SystemProp>,
    SrcGroups extends Record<string, (keyof SrcProps)[]>,
    SrcConds extends string = never,
    SrcSels extends string = never,
    SrcVocab extends string = never,
  >(
    this: SystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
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
  ): SystemBuilder<
    PropReg & SrcProps,
    GroupReg & SrcGroups,
    Conds | SrcConds,
    Sels | SrcSels,
    'inherit',
    Vocab | (string extends SrcVocab ? never : SrcVocab)
  >;
  extend<SrcVocab extends string = never>(
    this: SystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
    source: LibraryBundle<SrcVocab>
  ): SystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab | SrcVocab>;

  addSelectors<S extends Record<`_${string}`, string>>(
    selectors: S & {
      [K in keyof S]: K extends `_${string}`
        ? K extends BuiltInConditionAlias | NarrowedAliases<Conds>
          ? ReservedByConditionRegistry<K>
          : S[K]
        : UnprefixedSelectorAlias<`${K & (string | number)}`>;
    }
  ): SystemBuilder<
    PropReg,
    GroupReg,
    Conds,
    Sels | NarrowedAliases<Extract<keyof S, string>>,
    'extend',
    Vocab
  >;

  addConditions<C extends Record<`_${string}`, AtRuleValue>>(
    conditions: C & {
      [K in keyof C]: K extends `_${string}`
        ? K extends BuiltInSelectorAlias | NarrowedAliases<Sels>
          ? ReservedBySelectorRegistry<K>
          : C[K]
        : UnprefixedConditionAlias<`${K & (string | number)}`>;
    }
  ): SystemBuilder<
    PropReg,
    GroupReg,
    Conds | NarrowedAliases<Extract<keyof C, string>>,
    Sels,
    'extend',
    Vocab
  >;

  addGroup<Name extends string, Conf extends Record<string, SystemProp>>(
    name: Name extends keyof PropReg ? never : Name,
    authored: Conf
  ): SystemBuilder<
    PropReg & Conf,
    GroupReg & PropGroup<Name, { [Prop in keyof Conf]: true }>,
    Conds,
    Sels,
    'extend',
    Vocab
  >;

  addProps<
    Conf extends Record<string, SystemProp> &
      Partial<Record<Extract<keyof GroupReg, string>, never>>,
  >(
    authored: Conf
  ): SystemBuilder<PropReg & Conf, GroupReg, Conds, Sels, 'extend', Vocab>;

  build(): SystemBundle<PropReg, GroupReg, Conds, Sels, Vocab>;
}

export interface SystemBuilderConstructor {
  new <
    PropReg extends Record<string, SystemProp> = {},
    GroupReg extends Record<string, (keyof PropReg)[]> = {},
    Conds extends string = never,
    Sels extends string = never,
    Stage extends SystemBuilderStage = 'inherit',
    Vocab extends string = never,
  >(): SystemBuilder<PropReg, GroupReg, Conds, Sels, Stage, Vocab>;
  readonly prototype: SystemBuilder;
}

function asReactBuilderConstructor(ctor: {
  readonly prototype: object;
}): SystemBuilderConstructor {
  return ctor as SystemBuilderConstructor;
}

export const SystemBuilder: SystemBuilderConstructor =
  asReactBuilderConstructor(ReactSystemBuilderRuntime);

export function createSystem(config?: CreateSystemConfig): SystemBuilder {
  return ReactSystemBuilderRuntime.create(config);
}
