import { describe, expect, it } from 'vitest';

import {
  createColorModeController,
  observeColorMode,
} from '../src/appearance.js';
import { compose } from '../src/compose.js';
import { composeKit } from '../src/kit.js';
import { createComponent, createComposedFamily } from '../src/runtime.js';
import {
  defineVars,
  effectUiKitPropertyDescriptors,
  effectUiKitVarNames,
  kitVars,
} from '../src/vars.js';

import type { EffectUiBuilderLike } from '../src/types.js';

type ForwardHook = (node: MockHtmlBuilder) => MockHtmlBuilder;

/**
 * Minimal structural clone of Effect UI's `View.ElementBuilder` / `Html.Element`:
 * - immutable `copyBuilder` copying all own string-keyed properties (just like `View.ts`),
 * - `.forward(hook)` stack evaluated LIFO on `build()`,
 * - `.class(...)` and `.style(...)` replacing earlier attributes (matching `Html.ts`).
 */
class MockHtmlBuilder implements EffectUiBuilderLike {
  readonly tag: string;
  readonly elementAttrs: Readonly<Record<string, string>>;
  readonly hooks: readonly ForwardHook[];
  readonly content: readonly string[];

  constructor(
    tag: string,
    attrs: Readonly<Record<string, string>> = {},
    hooks: readonly ForwardHook[] = [],
    content: readonly string[] = []
  ) {
    this.tag = tag;
    this.elementAttrs = attrs;
    this.hooks = hooks;
    this.content = content;
  }

  private clone(patch: {
    elementAttrs?: Readonly<Record<string, string>>;
    hooks?: readonly ForwardHook[];
    content?: readonly string[];
  }): this {
    // SAFETY: mirrors Effect UI's `copyBuilder` generic fallback for builders
    // with extra own string-keyed fields (`Object.assign(Object.create(proto), this)`).
    const copy = Object.assign(
      Object.create(Object.getPrototypeOf(this)),
      this,
      patch
    ) as this;
    return copy;
  }

  attr(name: string, value: string | undefined): this {
    const next = { ...this.elementAttrs };
    if (value === undefined) {
      delete next[name];
    } else {
      next[name] = value;
    }
    return this.clone({ elementAttrs: next });
  }

  id(id: string): this {
    return this.attr('id', id);
  }

  class(...tokens: readonly (string | false | null | undefined)[]): this {
    const value = tokens.filter((t): t is string => Boolean(t)).join(' ');
    return this.attr('class', value === '' ? undefined : value);
  }

  style(declarations: Readonly<Record<string, string | undefined>>): this {
    const text = Object.entries(declarations)
      .filter((entry): entry is [string, string] => Boolean(entry[1]))
      .map(([name, val]) => `${name}:${val}`)
      .join(';');
    return this.attr('style', text === '' ? undefined : text);
  }

  children(...items: readonly string[]): MockHtmlBuilder {
    return this.clone({ content: [...this.content, ...items] });
  }

  forward(place: (node: EffectUiBuilderLike) => never): this {
    // SAFETY: mirrors `View.withForward`, storing the hook for `build()`.
    const hook = place as ForwardHook;
    return this.clone({ hooks: [...this.hooks, hook] });
  }
}

function buildMock(builder: MockHtmlBuilder): MockHtmlBuilder {
  if (builder.hooks.length === 0) return builder;
  const last = builder.hooks[builder.hooks.length - 1];
  const rest = builder.hooks.slice(0, -1);
  // SAFETY: mimics Effect UI's `forwardTo` stripping the outermost hook before invoking it.
  const finished = Object.assign(
    Object.create(Object.getPrototypeOf(builder)),
    builder,
    { hooks: rest }
  ) as MockHtmlBuilder;
  return buildMock(last(finished));
}

function makeMockHost() {
  return {
    div: new MockHtmlBuilder('div'),
    h2: new MockHtmlBuilder('h2'),
    button: new MockHtmlBuilder('button'),
    section: new MockHtmlBuilder('section'),
  };
}

interface FluentHeading extends MockHtmlBuilder {
  size(v: 'sm' | 'md' | 'lg'): FluentHeading;
  tone(v: 'default' | 'muted'): FluentHeading;
  truncated(active?: boolean): FluentHeading;
  p(v: string): FluentHeading;
  gap(v: string): FluentHeading;
}

describe('@animus-ui/effect-ui runtime', () => {
  it('chains cascade-ordered variants, states, system/custom props, and native Html methods while preserving instanceof', () => {
    const Heading = createComponent(
      'h2',
      'animus-Heading-1234',
      {
        variants: {
          size: { default: 'md' },
          tone: { default: 'default' },
        },
        states: ['truncated'],
        systemPropNames: ['p', 'gap'],
        customDynamicConfig: {
          gap: { property: 'gap' },
        },
        scope: ['animus', 'Heading_1234'],
      },
      { p: { md: 'animus-p-md' } }
    );

    const h = makeMockHost();
    // SAFETY: typed facade over the runtime-generated fluent methods for test assertions.
    const heading = (
      Heading as (host: ReturnType<typeof makeMockHost>) => FluentHeading
    )(h);
    const configured = heading
      .size('lg')
      .tone('muted')
      .truncated()
      .p('md')
      .gap('13px')
      .id('hero')
      .class('user-extra')
      .style({ color: 'tomato' })
      .children('Hello Effect UI');

    expect(configured instanceof MockHtmlBuilder).toBe(true);
    const built = buildMock(configured);
    expect(built.tag).toBe('h2');
    expect(built.elementAttrs.id).toBe('hero');
    expect(built.content).toEqual(['Hello Effect UI']);

    const classes = (built.elementAttrs.class ?? '').split(' ');
    expect(classes).toContain('animus-Heading-1234');
    expect(classes).toContain('animus-Heading-1234--size-lg');
    expect(classes).toContain('animus-Heading-1234--tone-muted');
    expect(classes).toContain('animus-Heading-1234--truncated');
    expect(classes).toContain('animus-p-md');
    expect(classes).toContain('animus-dyn-gap_Heading_1234');
    expect(classes[classes.length - 1]).toBe('user-extra');

    expect(built.elementAttrs.style).toBe(
      'color:tomato;--animus-gap_Heading_1234:13px'
    );
  });

  it('keeps intermediate presets immutable and overrides variants without leaking stale classes', () => {
    const Button = createComponent('button', 'animus-Btn-abcd', {
      variants: {
        tone: { default: 'neutral' },
        size: { default: 'md' },
      },
    });
    const h = makeMockHost();
    // SAFETY: typed test helper over the fluent methods created for `tone` and `size`.
    const base = (
      Button as (host: ReturnType<typeof makeMockHost>) => FluentHeading
    )(h)
      .tone('default')
      .size('md');

    const mutedSm = buildMock(base.tone('muted').size('sm'));
    const defaultLg = buildMock(base.size('lg'));

    expect(mutedSm.elementAttrs.class).toBe(
      'animus-Btn-abcd animus-Btn-abcd--tone-muted animus-Btn-abcd--size-sm'
    );
    expect(defaultLg.elementAttrs.class).toBe(
      'animus-Btn-abcd animus-Btn-abcd--tone-default animus-Btn-abcd--size-lg'
    );
  });

  it('composes cleanly with headless parts in both directions and isolates stacked Animus builders', () => {
    const Outer = createComponent('button', 'animus-Outer-1111', {
      variants: { tone: { default: 'default' } },
    });
    const Inner = createComponent('button', 'animus-Inner-2222', {
      variants: { size: { default: 'md' } },
    });

    const disclosureTrigger = (el: MockHtmlBuilder): MockHtmlBuilder => {
      // SAFETY: mirrors Effect UI's `p.part` forward hook adding ARIA attributes.
      const decorate = ((node: EffectUiBuilderLike) =>
        node.attr('aria-expanded', 'true').attr('type', 'button')) as (
        node: EffectUiBuilderLike
      ) => never;
      return el.forward(decorate);
    };

    const h = makeMockHost();
    // SAFETY: typed test helper for `Inner` fluent methods.
    const inner = (
      Inner as (host: ReturnType<typeof makeMockHost>) => FluentHeading
    )(h).size('lg');
    // SAFETY: typed test helper for `Outer` decorating an existing builder.
    const stacked = (Outer as (el: MockHtmlBuilder) => FluentHeading)(
      disclosureTrigger(inner)
    )
      .tone('muted')
      .class('extra');

    const built = buildMock(stacked);
    expect(built.elementAttrs['aria-expanded']).toBe('true');
    expect(built.elementAttrs.type).toBe('button');
    const classes = (built.elementAttrs.class ?? '').split(' ');
    expect(classes).toContain('animus-Inner-2222');
    expect(classes).toContain('animus-Inner-2222--size-lg');
    expect(classes).toContain('animus-Outer-1111');
    expect(classes).toContain('animus-Outer-1111--tone-muted');
    expect(classes).toContain('extra');
  });

  it('wraps Effect UI view functions via asComponent(target) without prop collisions', () => {
    const kitButton = (
      h: ReturnType<typeof makeMockHost>,
      opts: { readonly label: string }
    ): MockHtmlBuilder => h.button.attr('type', 'button').children(opts.label);

    const PrimaryButton = createComponent(
      // SAFETY: `kitButton` matches `EffectUiViewFunction` for the test host.
      kitButton as (...args: never[]) => EffectUiBuilderLike,
      'animus-PrimaryBtn-9999',
      { variants: { tone: { default: 'default' } } }
    );

    const h = makeMockHost();
    // SAFETY: typed invocation matching `kitButton`'s parameter tuple.
    const styled = (
      PrimaryButton as (
        host: ReturnType<typeof makeMockHost>,
        opts: { readonly label: string }
      ) => FluentHeading
    )(h, { label: 'Save' }).tone('muted');

    const built = buildMock(styled);
    expect(built.tag).toBe('button');
    expect(built.elementAttrs.type).toBe('button');
    expect(built.content).toEqual(['Save']);
    expect(built.elementAttrs.class).toBe(
      'animus-PrimaryBtn-9999 animus-PrimaryBtn-9999--tone-muted'
    );
  });

  it('provides React-free compose (with $vars) and appearance observation', () => {
    const Root = createComponent('section', 'animus-CardRoot-1', {});
    const Title = createComponent('h2', 'animus-CardTitle-2', {});
    const cardVars = defineVars('card', {
      pad: { syntax: '<length>', inherits: true, initialValue: '16px' },
    });
    const family = compose({ Root, Title }, { shared: {}, vars: cardVars });
    const runtimeFamily = createComposedFamily(
      { Root, Title },
      { name: 'Card', vars: cardVars }
    );
    expect(family.Root).toBe(Root);
    expect(family.$vars).toBe(cardVars);
    expect(runtimeFamily.Title).toBe(Title);
    expect(runtimeFamily.$vars).toBe(cardVars);
    const plainFamily = createComposedFamily({ Root, Title }, 'Card');
    expect('$vars' in plainFamily).toBe(false);

    const controller = createColorModeController({
      modes: ['light', 'dark'],
      initial: 'dark',
    });
    const seen: string[] = [];
    const unsubscribe = observeColorMode(controller, {
      onMode: (mode) => `mode:${mode}`,
      emit: (msg) => {
        seen.push(msg);
      },
    });
    controller.set('light');
    unsubscribe();
    controller.set('dark');
    expect(seen).toEqual(['mode:dark', 'mode:light']);
  });

  it('decorates polymorphic builders via asPart(null) and applies conditional contract default attrs without clobbering caller attrs', () => {
    const AlertPart = createComponent(null, 'animus-AlertPart-cafe', {
      variants: {
        intent: { default: 'info' },
      },
      contracts: [
        {
          when: { intent: 'danger' },
          attrs: { role: 'alert', 'aria-live': 'assertive' },
        },
        {
          whenTag: 'section',
          attrs: { 'data-region': 'true' },
        },
      ],
    });

    const h = makeMockHost();
    // SAFETY: typed test helper over `.asPart()` decorator.
    const decorate = AlertPart as (
      el: MockHtmlBuilder
    ) => MockHtmlBuilder & { intent(v: 'info' | 'danger'): MockHtmlBuilder };

    const dangerSection = buildMock(decorate(h.section).intent('danger'));
    expect(dangerSection.elementAttrs.role).toBe('alert');
    expect(dangerSection.elementAttrs['aria-live']).toBe('assertive');
    expect(dangerSection.elementAttrs['data-region']).toBe('true');
    expect(dangerSection.elementAttrs.class).toBe(
      'animus-AlertPart-cafe animus-AlertPart-cafe--intent-danger'
    );

    // Caller-supplied `role` wins over contract default.
    const overridden = buildMock(
      decorate(h.div).intent('danger').attr('role', 'status')
    );
    expect(overridden.elementAttrs.role).toBe('status');
    expect(overridden.elementAttrs['aria-live']).toBe('assertive');
    expect(overridden.elementAttrs['data-region']).toBeUndefined();
  });

  it('composes headless kit parts via composeKit with default tags, optional parts, and closure-scoped shared variants', () => {
    const Trigger = createComponent('button', 'animus-Trigger-1', {
      variants: { size: { default: 'md' } },
    });
    const Panel = createComponent('div', 'animus-Panel-2', {
      variants: { size: { default: 'md' } },
    });
    const TitlePart = createComponent(null, 'animus-TitlePart-3', {
      variants: { size: { default: 'md' } },
    });

    const mockDialog = (
      _h: ReturnType<typeof makeMockHost>,
      opts: {
        readonly open: boolean;
        readonly view: (parts: {
          readonly open: boolean;
          readonly trigger: (el: MockHtmlBuilder) => MockHtmlBuilder;
          readonly panel: (el: MockHtmlBuilder) => MockHtmlBuilder | undefined;
          readonly title: (el: MockHtmlBuilder) => MockHtmlBuilder;
        }) => readonly (MockHtmlBuilder | undefined)[];
      }
    ) =>
      opts.view({
        open: opts.open,
        trigger: (el) => el.attr('data-kit-trigger', 'true'),
        panel: (el) => (opts.open ? el.attr('data-open', '') : undefined),
        title: (el) => el.attr('id', 'dlg-title'),
      });

    const StyledDialog = composeKit(mockDialog, {
      trigger: Trigger,
      panel: Panel,
      title: TitlePart,
    });

    const h = makeMockHost();
    const openNodes = StyledDialog(h, {
      open: true,
      variants: { size: 'lg' },
      view: (d) => {
        expect(d.open).toBe(true);
        // SAFETY: `composeKit` wraps the mock dialog's `trigger` part with an element slot default tag.
        const triggerEl = (d.trigger as () => MockHtmlBuilder)();
        // SAFETY: `composeKit` preserves optional `panel` part returning `MockHtmlBuilder | undefined`.
        const panelEl = (d.panel as () => MockHtmlBuilder | undefined)();
        // SAFETY: `composeKit` wraps `title` as a `.asPart` slot accepting an explicit element builder.
        const titleEl = (d.title as (el: MockHtmlBuilder) => MockHtmlBuilder)(
          h.h2
        );
        return [triggerEl, panelEl, titleEl];
      },
    });

    const builtTrigger = buildMock(openNodes[0]!);
    const builtPanel = buildMock(openNodes[1]!);
    const builtTitle = buildMock(openNodes[2]!);
    expect(builtTrigger.tag).toBe('button');
    expect(builtTrigger.elementAttrs['data-kit-trigger']).toBe('true');
    expect(builtTrigger.elementAttrs.class).toBe(
      'animus-Trigger-1 animus-Trigger-1--size-lg'
    );
    expect(builtPanel.elementAttrs['data-open']).toBe('');
    expect(builtPanel.elementAttrs.class).toBe(
      'animus-Panel-2 animus-Panel-2--size-lg'
    );
    expect(builtTitle.tag).toBe('h2');
    expect(builtTitle.elementAttrs.id).toBe('dlg-title');
    expect(builtTitle.elementAttrs.class).toBe(
      'animus-TitlePart-3 animus-TitlePart-3--size-lg'
    );

    // Closed optional part stays `undefined`.
    const closedNodes = StyledDialog(h, {
      open: false,
      view: (d) => {
        // SAFETY: `composeKit` preserves optional `panel` part returning `undefined` when closed.
        const panelFn = d.panel as () => MockHtmlBuilder | undefined;
        return [panelFn()];
      },
    });
    expect(closedNodes[0]).toBeUndefined();
  });

  it('provides typed defineVars and complete @effect/ui-kit CSS variable manifest', () => {
    const cardVars = defineVars('card', {
      pad: { syntax: '<length>', inherits: true, initialValue: '16px' },
      accentColor: { syntax: '<color>', inherits: true },
    });
    expect(cardVars.pad.name).toBe('--card-pad');
    expect(cardVars.pad.ref).toBe('var(--card-pad)');
    expect(cardVars.pad.fallback('8px')).toBe('var(--card-pad, 8px)');
    expect(cardVars.accentColor.name).toBe('--card-accent-color');
    expect(cardVars.$names).toEqual(['--card-pad', '--card-accent-color']);
    expect(cardVars.$propertyDescriptors()).toEqual({
      'card-pad': { syntax: '<length>', inherits: true, initialValue: '16px' },
      'card-accent-color': { syntax: '<color>', inherits: true },
    });

    expect(kitVars.collapsible.panel.height.name).toBe(
      '--collapsible-panel-height'
    );
    expect(kitVars.collapsible.panel.height.ref).toBe(
      'var(--collapsible-panel-height)'
    );
    expect(kitVars.scrollArea.viewport.overflowYStart.inherits).toBe(false);
    expect(kitVars.dialog.popup.nestedDialogs.external).toBe(true);
    expect(effectUiKitVarNames.length).toBeGreaterThanOrEqual(40);
    expect(
      effectUiKitPropertyDescriptors['collapsible-panel-height']?.syntax
    ).toBe('<length>');
  });
});
