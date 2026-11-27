import {
  type ClassResolver,
  type CompoundEntry,
  createClassResolver,
  createSystem as createRawSystem,
  type SystemProp,
  type VariantConfig,
} from '@animus-ui/core';
import {
  admittedPropNames,
  assertDisjointStylingNames,
  deepMerge,
  uncompiledDefinition,
  withDefaultKey,
} from '@animus-ui/core/binding';

import { createComponent, type EffectUiComponentConfig } from './runtime.js';

import type {
  ContractRuleEntry,
  EffectUiBuilderLike,
  EffectUiStyleValue,
  EffectUiSystemBuilder,
  EffectUiSystemInstance,
  EffectUiViewFunction,
} from './types.js';

interface EmittedVariantEntry {
  options: string[];
  default?: string;
}

type PropMap = Record<string, SystemProp>;
type GroupMap = Record<string, string[]>;
type VariantMap = Record<string, VariantConfig>;
type StyleRecord = Record<string, EffectUiStyleValue>;
type StateMap = Record<string, StyleRecord>;
type ActiveMap = Record<string, true>;

/**
 * Runtime uncompiled builder matching Animus's cascade-ordered definition API,
 * terminating in Effect UI element factories, parts, or wrapped views.
 */
class EffectUiDefinitionBuilder {
  readonly propRegistry: PropMap;
  readonly groupRegistry: GroupMap;
  readonly baseStyles: StyleRecord;
  readonly variants: VariantMap;
  readonly statesConfig: StateMap;
  readonly activeGroups: ActiveMap;
  readonly custom: PropMap;
  readonly compounds: CompoundEntry[];
  readonly contracts: readonly ContractRuleEntry[];

  constructor(
    props: PropMap,
    groups: GroupMap,
    base: StyleRecord = {},
    variants: VariantMap = {},
    states: StateMap = {},
    activeGroups: ActiveMap = {},
    custom: PropMap = {},
    compounds: CompoundEntry[] = [],
    contracts: readonly ContractRuleEntry[] = []
  ) {
    this.propRegistry = props;
    this.groupRegistry = groups;
    this.baseStyles = base;
    this.variants = variants;
    this.statesConfig = states;
    this.activeGroups = activeGroups;
    this.custom = custom;
    this.compounds = compounds;
    this.contracts = contracts;
  }

  styles(base: StyleRecord): EffectUiDefinitionBuilder {
    return new EffectUiDefinitionBuilder(
      this.propRegistry,
      this.groupRegistry,
      deepMerge(this.baseStyles, base),
      this.variants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      this.compounds,
      this.contracts
    );
  }

  variant(config: VariantConfig): EffectUiDefinitionBuilder {
    const key = config.prop ?? 'variant';
    const normalized = withDefaultKey(config);
    return new EffectUiDefinitionBuilder(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      { ...this.variants, [key]: normalized },
      this.statesConfig,
      this.activeGroups,
      this.custom,
      this.compounds,
      this.contracts
    );
  }

  compound(
    condition: Record<string, string>,
    styles: StyleRecord
  ): EffectUiDefinitionBuilder {
    return new EffectUiDefinitionBuilder(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      [...this.compounds, { condition, styles }],
      this.contracts
    );
  }

  states(states: StateMap): EffectUiDefinitionBuilder {
    return new EffectUiDefinitionBuilder(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      deepMerge(this.statesConfig, states),
      this.activeGroups,
      this.custom,
      this.compounds,
      this.contracts
    );
  }

  system(picked: ActiveMap): EffectUiDefinitionBuilder {
    return new EffectUiDefinitionBuilder(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      { ...this.activeGroups, ...picked },
      this.custom,
      this.compounds,
      this.contracts
    );
  }

  props(custom: PropMap): EffectUiDefinitionBuilder {
    return new EffectUiDefinitionBuilder(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      this.activeGroups,
      { ...this.custom, ...custom },
      this.compounds,
      this.contracts
    );
  }

  contract(rule: ContractRuleEntry): EffectUiDefinitionBuilder {
    return new EffectUiDefinitionBuilder(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      this.compounds,
      [...this.contracts, rule]
    );
  }

  extend(): EffectUiDefinitionBuilder {
    return new EffectUiDefinitionBuilder(
      this.propRegistry,
      this.groupRegistry,
      this.baseStyles,
      this.variants,
      this.statesConfig,
      this.activeGroups,
      this.custom,
      this.compounds,
      this.contracts
    );
  }

  asElement(tag: string): ((...args: never[]) => EffectUiBuilderLike) & {
    extend(): EffectUiDefinitionBuilder;
  } {
    const config: EffectUiComponentConfig = {
      ...this._buildComponentConfig(),
      uncompiled: uncompiledDefinition(`<${tag}>`),
    };
    const factory = createComponent(tag, '', config);
    return Object.assign(factory, { extend: this.extend.bind(this) });
  }

  asPart(tags?: readonly string[]): ((
    ...args: never[]
  ) => EffectUiBuilderLike) & {
    extend(): EffectUiDefinitionBuilder;
  } {
    const label = tags && tags.length > 0 ? `<${tags.join('|')}>` : 'part';
    const config: EffectUiComponentConfig = {
      ...this._buildComponentConfig(),
      uncompiled: uncompiledDefinition(`an Effect UI ${label} part`),
    };
    const factory = createComponent(null, '', config);
    return Object.assign(factory, { extend: this.extend.bind(this) });
  }

  asComponent(target: EffectUiViewFunction): ((
    ...args: never[]
  ) => EffectUiBuilderLike) & {
    extend(): EffectUiDefinitionBuilder;
  } {
    const config: EffectUiComponentConfig = {
      ...this._buildComponentConfig(),
      uncompiled: uncompiledDefinition(
        `an Effect UI component wrapping ${target.name || 'an anonymous view'}`
      ),
    };
    const factory = createComponent(target, '', config);
    return Object.assign(factory, { extend: this.extend.bind(this) });
  }

  asClass(): ClassResolver {
    const config = {
      ...this._buildComponentConfig(),
      uncompiled: uncompiledDefinition('a class resolver'),
    };
    return createClassResolver('', config);
  }

  _buildComponentConfig(): EffectUiComponentConfig {
    assertDisjointStylingNames(
      this.variants,
      Object.keys(this.statesConfig),
      this.groupRegistry,
      this.propRegistry,
      this.activeGroups
    );
    const variantConfig: Record<string, EmittedVariantEntry> = {};
    for (const [key, vc] of Object.entries(this.variants)) {
      const prop = vc.prop ?? key;
      const entry: EmittedVariantEntry = {
        options: Object.keys(vc.variants || {}),
      };
      if (vc.defaultVariant !== undefined) {
        entry.default = vc.defaultVariant;
      }
      variantConfig[prop] = entry;
    }
    const states = Object.keys(this.statesConfig);
    const config: EffectUiComponentConfig = {
      systemPropNames: admittedPropNames(
        this.propRegistry,
        this.groupRegistry,
        this.activeGroups,
        this.custom
      ),
    };
    if (Object.keys(variantConfig).length > 0) {
      config.variants = variantConfig;
    }
    if (states.length > 0) {
      config.states = states;
    }
    if (this.contracts.length > 0) {
      config.contracts = this.contracts;
    }
    return config;
  }
}

interface RawSealedLike {
  readonly propRegistry: PropMap;
  readonly groupRegistry: GroupMap;
  serialize(): {
    propConfig: string;
    groupRegistry: string;
    selectorAliases: string;
    conditionAliases: string;
  };
}

function wrapSealedSystem(rawSealed: RawSealedLike): RawSealedLike {
  const root = new EffectUiDefinitionBuilder(
    rawSealed.propRegistry,
    rawSealed.groupRegistry
  );
  // Inherit `rawSealed` directly so `serialize()`, `getVocabularyRecord()`,
  // `getRegistrySnapshot()`, and internal loader symbols remain intact.
  // SAFETY: `Object.create(rawSealed)` preserves every property and method
  // read by `animus-system-loader` while binding Effect UI definition chains.
  const wrapped = Object.create(rawSealed) as RawSealedLike;
  return Object.assign(wrapped, {
    styles: root.styles.bind(root),
    variant: root.variant.bind(root),
    compound: root.compound.bind(root),
    states: root.states.bind(root),
    system: root.system.bind(root),
    props: root.props.bind(root),
    contract: root.contract.bind(root),
    asElement: root.asElement.bind(root),
    asPart: root.asPart.bind(root),
    asComponent: root.asComponent.bind(root),
    asClass: root.asClass.bind(root),
  });
}

interface RawBundleLike {
  readonly system: RawSealedLike;
  createGlobalStyles(
    styles: Record<string, StyleRecord>
  ): Record<string, StyleRecord>;
  createKeyframes(definitions: Record<string, StyleRecord>): StyleRecord;
  createPositionTry(definitions: Record<string, StyleRecord>): StyleRecord;
  createViewTransitions(definitions: Record<string, StyleRecord>): StyleRecord;
  registerGlobalStyles(
    map: Record<string, Record<string, StyleRecord>>
  ): RawBundleLike;
  registerKeyframes(map: Record<string, StyleRecord>): RawBundleLike;
  registerPositionTry(map: Record<string, StyleRecord>): RawBundleLike;
  registerViewTransitions(map: Record<string, StyleRecord>): RawBundleLike;
  seal(): RawSealedLike;
}

function wrapBundle(rawBundle: RawBundleLike): RawBundleLike {
  // SAFETY: inherits all bundle factory methods while re-wrapping registration
  // returns and `seal()`.
  const wrapped = Object.create(rawBundle) as RawBundleLike;
  return Object.assign(wrapped, {
    get system(): RawSealedLike {
      return wrapSealedSystem(rawBundle.system);
    },
    registerGlobalStyles(
      map: Record<string, Record<string, StyleRecord>>
    ): RawBundleLike {
      return wrapBundle(rawBundle.registerGlobalStyles(map));
    },
    registerKeyframes(map: Record<string, StyleRecord>): RawBundleLike {
      return wrapBundle(rawBundle.registerKeyframes(map));
    },
    registerPositionTry(map: Record<string, StyleRecord>): RawBundleLike {
      return wrapBundle(rawBundle.registerPositionTry(map));
    },
    registerViewTransitions(map: Record<string, StyleRecord>): RawBundleLike {
      return wrapBundle(rawBundle.registerViewTransitions(map));
    },
    seal(): RawSealedLike {
      return wrapSealedSystem(rawBundle.seal());
    },
  });
}

interface RawBuilderLike {
  addProps(props: PropMap): RawBuilderLike;
  addGroup(name: string, props: PropMap): RawBuilderLike;
  addSelectors(selectors: Record<string, string>): RawBuilderLike;
  addConditions(conditions: Record<string, EffectUiStyleValue>): RawBuilderLike;
  extend(system: RawSealedLike): RawBuilderLike;
  build(): RawBundleLike;
}

type RawSystemSource = ReturnType<typeof createRawSystem> | RawBuilderLike;

function wrapRawBuilder(rawBuilder: RawSystemSource): EffectUiSystemBuilder {
  // SAFETY: `rawBuilder` is `@animus-ui/core`'s `SystemBuilder` instance;
  // every method forwards to it while re-wrapping chained returns so `.seal()`
  // yields an `EffectUiSystemInstance`.
  const builder = rawBuilder as RawBuilderLike;
  // SAFETY: `Object.create(rawBuilder)` inherits all loader symbols and
  // `Object.assign` installs the wrapped `EffectUiSystemBuilder` methods.
  return Object.assign(Object.create(rawBuilder), {
    addProps(props: PropMap): EffectUiSystemBuilder {
      return wrapRawBuilder(builder.addProps(props));
    },
    addGroup(name: string, props: PropMap): EffectUiSystemBuilder {
      return wrapRawBuilder(builder.addGroup(name, props));
    },
    addSelectors(selectors: Record<string, string>): EffectUiSystemBuilder {
      return wrapRawBuilder(builder.addSelectors(selectors));
    },
    addConditions(
      conditions: Record<string, EffectUiStyleValue>
    ): EffectUiSystemBuilder {
      return wrapRawBuilder(builder.addConditions(conditions));
    },
    extend(system: RawSealedLike): EffectUiSystemBuilder {
      return wrapRawBuilder(builder.extend(system));
    },
    build(): RawBundleLike {
      return wrapBundle(builder.build());
    },
  }) as EffectUiSystemBuilder;
}

/**
 * Creates a design system whose sealed instance emits cascade-ordered Effect UI
 * builders instead of React components.
 */
export function createSystem(): EffectUiSystemBuilder {
  return wrapRawBuilder(createRawSystem());
}

/**
 * Re-binds an already-sealed `@animus-ui/core` instance so its definition
 * chains terminate in Effect UI builders while sharing the exact same token,
 * group, selector, and condition vocabulary.
 */
export function bindEffectUiSystem<
  PR extends Record<string, SystemProp>,
  GR extends Record<string, (keyof PR)[]>,
  Conds extends string = never,
  Sels extends string = never,
>(system: {
  readonly propRegistry: PR;
  readonly groupRegistry: GR;
  serialize(): {
    propConfig: string;
    groupRegistry: string;
    selectorAliases: string;
    conditionAliases: string;
  };
}): EffectUiSystemInstance<PR, GR, Conds, Sels> {
  // SAFETY: `system` is a sealed Animus system whose structural methods match `RawSealedLike`.
  const raw = system as RawSealedLike;
  // SAFETY: `wrapSealedSystem` preserves loader symbols and exposes Effect UI terminals.
  return wrapSealedSystem(raw) as EffectUiSystemInstance<PR, GR, Conds, Sels>;
}
