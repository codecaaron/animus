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
    // SAFETY: `ReactSystemBuilderRuntime` subclasses `CoreSystemBuilder` with
    // `mintReactRoot`, so every built/sealed instance is an `Animus` React root.
    return created as SystemBuilder;
  }
}

export type SystemInstance<
  PropReg extends Record<string, SystemProp>,
  GroupReg extends Record<string, (keyof PropReg)[]>,
  Conds extends string = never,
  Sels extends string = never,
  // Unknown by default, so the four-axis annotation accepts any built system.
  Vocab extends string = string,
> = Animus<PropReg, GroupReg> & {
  toConfig(): SerializedConfig;
  /**
   * Frozen registry state captured at `build()` — what `extend()` merges
   * from. Optional only for systems built by an older @animus-ui/core.
   */
  getRegistrySnapshot?(): RegistrySnapshot;
} & RegistryBrand<Conds, Sels> &
  ExtendSource<PropReg, GroupReg, Conds, Sels, Vocab>;

/**
 * What `seal()` returns. The registered names ride as phantom type state so
 * `.extend()` can make a collision a compile error in a consumer's chain.
 * They ride in a one-element tuple: inferring from a bare optional `never`
 * yields `string`, which made an empty system's vocabulary every name.
 */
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

/**
 * The `build()` return. Registration is linear — chain the returned bundle;
 * one `seal()` per bundle, and later registering or re-sealing throws.
 */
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
  /**
   * The registration key must equal the collection's module-scope export
   * name — references resolve by export name. Registration is linear.
   */
  registerKeyframes<M extends Record<string, RegisterableKeyframes>>(
    map: M &
      LiteralKeyMap<M> & {
        [K in Extract<keyof M, Vocab>]: VocabularyNameCollision<K & string>;
      }
  ): SystemBundle<PropReg, GroupReg, Conds, Sels, Vocab | (keyof M & string)>;
  /**
   * Keys equal the collection's module-scope export name, as for
   * keyframes; each fallback position emits one `@position-try` rule.
   */
  registerPositionTry<M extends Record<string, RegisterablePositionTries>>(
    map: M &
      LiteralKeyMap<M> & {
        [K in Extract<keyof M, Vocab>]: VocabularyNameCollision<K & string>;
      }
  ): SystemBundle<PropReg, GroupReg, Conds, Sels, Vocab | (keyof M & string)>;
  /**
   * Keys equal the collection's module-scope export name, as for
   * keyframes; each transition's slots emit view-transition pseudo-element
   * rules scoped to its class.
   */
  registerViewTransitions<
    M extends Record<string, RegisterableViewTransitions>,
  >(
    map: M &
      LiteralKeyMap<M> & {
        [K in Extract<keyof M, Vocab>]: VocabularyNameCollision<K & string>;
      }
  ): SystemBundle<PropReg, GroupReg, Conds, Sels, Vocab | (keyof M & string)>;
  /**
   * Keys equal the block's module-scope export name. Blocks and keyframes
   * collections share ONE vocabulary name-space. Blocks marked `unlayered`
   * emit after `@layer anm-global`, outside every layer, in registration
   * order.
   */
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
  // Without a member referencing Stage, 'inherit' and 'extend' builders stay
  // mutually assignable and the `this`-typed `from()` gate never fires.
  readonly [STAGE_BRAND]?: Stage;

  /**
   * @deprecated Use `extend(source)`, which merges the source's registries.
   * `from()` admits types and discovery membership only — no merge.
   */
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
  /**
   * @deprecated Use `extend(source)`. A `LibraryBundle` annotation has
   * already erased the system half's generics — no type surface to admit.
   */
  from(
    this: SystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
    source: LibraryBundle<string>
  ): SystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>;

  /**
   * Merges the source's prop, group, selector, and condition registries;
   * identical entries coalesce, divergent ones throw naming both origins.
   */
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
    // A source typed through the four-axis `SystemInstance` annotation has
    // vocabulary `string`: unknown, so treated as erased, not as every name.
    Vocab | (string extends SrcVocab ? never : SrcVocab)
  >;
  /**
   * A `LibraryBundle` annotation has erased the system half's generics: the
   * runtime merge is identical, but no source types are admitted.
   */
  extend<SrcVocab extends string = never>(
    this: SystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab>,
    source: LibraryBundle<SrcVocab>
  ): SystemBuilder<PropReg, GroupReg, Conds, Sels, 'inherit', Vocab | SrcVocab>;

  /**
   * Registers `_` aliases → `&`-relative selectors. The cross-registry clash
   * is checked in VALUE position: `Exclude` on a `_${string}` key is a no-op.
   */
  addSelectors<S extends Record<`_${string}`, string>>(
    selectors: S & {
      [K in keyof S]: K extends BuiltInConditionAlias | NarrowedAliases<Conds>
        ? ReservedByConditionRegistry<K & string>
        : S[K];
    }
  ): SystemBuilder<
    PropReg,
    GroupReg,
    Conds,
    Sels | NarrowedAliases<Extract<keyof S, string>>,
    'extend',
    Vocab
  >;

  /**
   * Registers `_` aliases → at-rule strings; user aliases override built-ins
   * of the same name. A selector-owned key maps to the branded rejection.
   */
  addConditions<C extends Record<`_${string}`, AtRuleValue>>(
    conditions: C & {
      [K in keyof C]: K extends BuiltInSelectorAlias | NarrowedAliases<Sels>
        ? ReservedBySelectorRegistry<K & string>
        : C[K];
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
  // SAFETY: `ReactSystemBuilderRuntime` subclasses `CoreSystemBuilder` with
  // `mintReactRoot`, so every built/sealed instance is an `Animus` React root and
  // `instanceof SystemBuilder` holds across every chained return.
  return ctor as SystemBuilderConstructor;
}

export const SystemBuilder: SystemBuilderConstructor =
  asReactBuilderConstructor(ReactSystemBuilderRuntime);

export function createSystem(config?: CreateSystemConfig): SystemBuilder {
  return ReactSystemBuilderRuntime.create(config);
}
