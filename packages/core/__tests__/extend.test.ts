import { describe, expect, it } from 'vitest';

import { createSystem, createTransform, type Prop } from '../src';

function prop(overrides: Partial<Prop> = {}): Prop {
  return { property: 'margin', ...overrides };
}

describe('SystemBuilder extend()', () => {
  const buildKit = () =>
    createSystem()
      .addGroup('layout', {
        gap: prop({ property: 'gap', scale: 'space' }),
      })
      .build()
      .seal();

  it('coalesces byte-equivalent definitions from source and consumer', () => {
    const kitDs = createSystem()
      .addProps({ m: prop({ scale: 'space' }) })
      .build()
      .seal();
    const { system } = createSystem()
      .extend(kitDs)
      .addProps({ m: prop({ scale: 'space' }) })
      .build();

    expect(JSON.parse(system.toConfig().propConfig)).toEqual({
      m: { property: 'margin', scale: 'space', strict: true },
    });
  });

  it('fails a consumer addProps that diverges from an extended prop, naming both origins', () => {
    const kitDs = buildKit();
    expect(() =>
      createSystem()
        .extend(kitDs)
        .addProps({ gap: prop({ property: 'gap', scale: 'sizes' }) })
    ).toThrow(
      /Prop "gap".*Existing \(extended source #1\): property="gap", scale="space".*Incoming \(builder state\): property="gap", scale="sizes"/
    );
  });

  it('fails a consumer addGroup that diverges from an extended prop, naming both origins', () => {
    const kitDs = buildKit();
    expect(() =>
      createSystem()
        .extend(kitDs)
        .addGroup('spacing', { gap: prop({ property: 'gap', scale: 'sizes' }) })
    ).toThrow(/extended source #1.*builder state/s);
  });

  it('fails divergent sibling selector aliases naming both sources, order-independent', () => {
    const kitA = createSystem()
      .addSelectors({ _hover: '&:hover:not([data-frozen])' })
      .build()
      .seal();
    const kitB = createSystem()
      .addSelectors({ _hover: '&:hover, &[data-hover]' })
      .build()
      .seal();

    expect(() => createSystem().extend(kitA).extend(kitB)).toThrow(
      /selector alias "_hover".*extended source #1.*extended source #2/s
    );
    expect(() => createSystem().extend(kitB).extend(kitA)).toThrow(
      /selector alias "_hover".*extended source #1.*extended source #2/s
    );
  });

  it('fails divergent sibling prop definitions naming both sources, order-independent', () => {
    const kitA = createSystem()
      .addProps({ gap: prop({ property: 'gap', scale: 'space' }) })
      .build()
      .seal();
    const kitB = createSystem()
      .addProps({ gap: prop({ property: 'gap', scale: 'sizes' }) })
      .build()
      .seal();

    expect(() => createSystem().extend(kitA).extend(kitB)).toThrow(
      /Prop "gap".*Existing \(extended source #1\).*Incoming \(extended source #2\)/
    );
    expect(() => createSystem().extend(kitB).extend(kitA)).toThrow(
      /Prop "gap".*Existing \(extended source #1\).*Incoming \(extended source #2\)/
    );
  });

  it('fails one package present as two divergent instances, identifying both', () => {
    const v1 = createSystem()
      .addProps({ gap: prop({ property: 'gap', scale: 'space' }) })
      .build()
      .seal();
    const v2 = createSystem()
      .addProps({ gap: prop({ property: 'gap', scale: 'spacing' }) })
      .build()
      .seal();

    expect(() => createSystem().extend(v1).extend(v2)).toThrow(
      /extended source #1.*extended source #2/s
    );
  });

  it('fails divergent sibling condition aliases naming both sources', () => {
    const kitA = createSystem()
      .addConditions({ _compact: '@media (max-width: 400px)' })
      .build()
      .seal();
    const kitB = createSystem()
      .addConditions({ _compact: '@media (max-width: 500px)' })
      .build()
      .seal();

    expect(() => createSystem().extend(kitA).extend(kitB)).toThrow(
      /condition alias "_compact".*extended source #1.*extended source #2/s
    );
  });

  it('fails divergent sibling group membership naming both sources', () => {
    const kitA = createSystem()
      .addGroup('layout', { gap: prop({ property: 'gap' }) })
      .build()
      .seal();
    const kitB = createSystem()
      .addGroup('layout', {
        gap: prop({ property: 'gap' }),
        rowGap: prop({ property: 'rowGap' }),
      })
      .build()
      .seal();

    expect(() => createSystem().extend(kitA).extend(kitB)).toThrow(
      /group "layout".*Existing \(extended source #1\): \[gap\].*Incoming \(extended source #2\): \[gap, rowGap\]/
    );
  });

  it('fails cross-registry name collisions between extended sources, both directions', () => {
    const conditionKit = createSystem()
      .addConditions({ _compact: '@media (max-width: 400px)' })
      .build()
      .seal();
    const selectorKit = createSystem()
      .addSelectors({ _compact: '&[data-compact]' })
      .build()
      .seal();

    expect(() =>
      createSystem().extend(conditionKit).extend(selectorKit)
    ).toThrow(/selector alias "_compact".*registered as a condition alias/s);
    expect(() =>
      createSystem().extend(selectorKit).extend(conditionKit)
    ).toThrow(/condition alias "_compact".*registered as a selector alias/s);
  });

  it('fails group-name-vs-prop-name cross-collisions between extended sources', () => {
    const propKit = createSystem()
      .addProps({ card: prop({ property: 'gridArea' }) })
      .build()
      .seal();
    const groupKit = createSystem()
      .addGroup('card', { cardPad: prop({ property: 'padding' }) })
      .build()
      .seal();

    expect(() => createSystem().extend(propKit).extend(groupKit)).toThrow(
      /group name "card".*collides with an existing prop name/
    );
    expect(() => createSystem().extend(groupKit).extend(propKit)).toThrow(
      /prop "card".*collides with an existing group name/
    );
  });

  // Function equality cannot be inferred from source text: equal-looking
  // functions may capture different closure values.
  it('coalesces repeated extension of one cached kit instance', () => {
    const buildDualKit = () =>
      createSystem()
        .addGroup('surface', {
          px: prop({
            property: 'paddingLeft',
            transform: createTransform('px', (v) => `${v}px`),
          }),
          glow: prop({
            property: 'boxShadow',
            transform: (value) => `0 0 ${value}px`,
          }),
        })
        .addSelectors({ _cardHover: '&[data-card]:hover' })
        .addConditions({ _compact: '@media (max-width: 400px)' })
        .build()
        .seal();

    const kit = buildDualKit();
    const once = createSystem().extend(kit).build().system.toConfig();
    const twice = createSystem()
      .extend(kit)
      .extend(kit)
      .build()
      .system.toConfig();

    // `transforms` carries live function references, so the serialized fields
    // and the transform key set are the comparable surface.
    expect(twice.propConfig).toEqual(once.propConfig);
    expect(twice.groupRegistry).toEqual(once.groupRegistry);
    expect(twice.selectorAliases).toEqual(once.selectorAliases);
    expect(twice.conditionAliases).toEqual(once.conditionAliases);
    expect(Object.keys(twice.transforms)).toEqual(Object.keys(once.transforms));
  });

  // Byte-identical source with divergent closure captures coalesces and the
  // first registration wins; identity comparison false-conflicts dual installs.
  it('coalesces equal-source transforms that capture different closure values (documented residual)', () => {
    const buildUnitKit = (unit: string) =>
      createSystem()
        .addProps({
          size: prop({
            property: 'width',
            transform: createTransform('unit', (value) => `${value}${unit}`),
          }),
        })
        .build()
        .seal();

    const { system } = createSystem()
      .extend(buildUnitKit('px'))
      .extend(buildUnitKit('rem'))
      .build();
    const config = system.toConfig();
    const size = JSON.parse(config.propConfig).size;
    expect(size.transform).toBe('unit');
    expect(config.transforms[size.transformId](4)).toBe('4px');
  });

  it('coalesces structurally equal inline object and array scales', () => {
    const buildScaledKit = () =>
      createSystem()
        .addProps({
          mapped: prop({ scale: { sm: '4px', lg: '8px' } }),
          listed: prop({ scale: ['4px', '8px'] }),
        })
        .build()
        .seal();

    expect(() =>
      createSystem().extend(buildScaledKit()).extend(buildScaledKit()).build()
    ).not.toThrow();
  });
});
