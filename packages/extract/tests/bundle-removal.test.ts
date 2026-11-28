import { describe, expect, test } from 'vitest';

import {
  outputEvidence,
  removeComponentRules,
  shippedClasses,
  unbundledComponents,
} from '../pipeline/bundle-removal';

import type { ManifestComponentDescriptor } from '../pipeline/manifest-schema';

const component = (
  binding: string,
  className: string,
  extendsFrom: string | null = null
) =>
  ({
    binding,
    class_name: className,
    extends_from: extendsFrom,
  }) as ManifestComponentDescriptor;

describe('removeComponentRules', () => {
  test('removes only the rules every selector of which needs a removed class', () => {
    const css = [
      '@layer anm-base{.dead{color:red}.live{color:blue}:where(.dead){margin:0}}',
      '@layer anm-variants{.dead--size-sm{padding:1px}.live--size-sm{padding:2px}}',
      '@layer anm-compounds{.live--x .dead{margin:0}.dead,.live{order:1}}',
      '@layer anm-states{.live:not(.dead){gap:1px}:is(.dead,.live) span{gap:2px}:is(.dead,.dead--size-sm) b{gap:3px}.live:has(.dead){gap:4px}.live:not(.cond){gap:5px}:host(.hosted){gap:6px}}',
      '@layer anm-system{.u_a{gap:4px}}',
      '@keyframes dead{to{opacity:1}}',
    ].join('');
    const {
      css: out,
      went,
      kept,
    } = removeComponentRules(css, new Set(['dead', 'cond', 'hosted']));
    expect(out).not.toBeNull();
    expect(out).not.toMatch(
      /\.dead\{|\.dead--size-sm\{|\.live--x \.dead|:where\(\.dead\)|:is\(\.dead,\.dead--size-sm\)/
    );
    for (const stays of [
      '.live{color:blue}',
      '.live--size-sm{padding:2px}',
      '.live{order:1}',
      '.live:not(.dead){gap:1px}',
      ':is(.dead,.live) span{gap:2px}',
      '.live:has(.dead){gap:4px}',
      '.live:not(.cond){gap:5px}',
      ':host(.hosted){gap:6px}',
      '.u_a{gap:4px}',
      '@keyframes dead',
    ]) {
      expect(out).toContain(stays);
    }
    expect([...went]).toEqual(['dead']);
    expect(Object.fromEntries(kept)).toEqual({
      dead: 'conditional',
      cond: 'conditional',
      hosted: 'conditional',
    });
    expect(removeComponentRules(css, new Set(['other'])).css).toBeNull();
  });

  test('a kept selector in a mixed list survives removal byte for byte', () => {
    const dead = new Set(['dead', 'gone']);
    const cut = (css: string) => removeComponentRules(css, dead).css;
    expect(cut('.dead,.live{a:1}')).toBe('.live{a:1}');
    expect(cut('.live,.dead{a:1}')).toBe('.live{a:1}');
    expect(cut('.a,.dead,.gone:hover,.b{a:1}')).toBe('.a,.b{a:1}');
    expect(cut('.dead , .live > p , .gone::after {a:1}')).toBe(
      ' .live > p {a:1}'
    );
    expect(cut('[data-x="a,b"].live,.dead{a:1}')).toBe(
      '[data-x="a,b"].live{a:1}'
    );
    expect(cut(':is(.x,.y) .live,.dead .z{a:1}')).toBe(':is(.x,.y) .live{a:1}');
    expect(
      cut(
        '@layer l{@media (min-width:1px){.live:focus-visible,.dead:focus-visible{a:1}}}'
      )
    ).toBe('@layer l{@media (min-width:1px){.live:focus-visible{a:1}}}');
    expect(cut('.dead[data-x=x i],.dead:lang(en),.live{a:1}')).toBe(
      '.live{a:1}'
    );
    for (const whole of [
      '.live,.dead:has(.x){a:1}',
      '.live,.dead::-webkit-scrollbar{a:1}',
      '.live,.dead:-moz-focusring{a:1}',
      '.live,.dead:user-invalid{a:1}',
      '.live,.dead:nth-child(2 of .x){a:1}',
      '@layer test{.dead[data-x=x s],.live{color:red}}',
      '@layer test{.dead:lang(en,fr),.live{color:red}}',
      '.live,.dead{a:1;&:hover{b:2}}',
      '.p{.live,.dead{a:1}}',
    ]) {
      expect(cut(whole), whole).toBeNull();
    }
    const { went, kept } = removeComponentRules(
      '.dead,.live{a:1}.gone:has(.x),.live{b:2}',
      dead
    );
    expect([...went]).toEqual(['dead']);
    expect(Object.fromEntries(kept)).toEqual({ gone: 'shared-list' });
  });

  test('drops an at-rule removal empties and keeps @layer blocks', () => {
    const { css: out, went } = removeComponentRules(
      [
        '@layer anm-base{@media (min-width:1px){.dead{color:red}}}',
        '@layer anm-states{.live{color:red}}',
        '@supports (display:grid){@container (min-width:2px){.deep:hover{color:red}}}',
        '@media (min-width:3px){.dead{color:red}.live{color:red}}',
      ].join(''),
      new Set(['dead', 'deep'])
    );
    expect([...went].sort()).toEqual(['dead', 'deep']);
    expect(out).toBe(
      '@layer anm-base{}@layer anm-states{.live{color:red}}@media (min-width:3px){.live{color:red}}'
    );
  });
});

describe('removeComponentRules keeps kept rules', () => {
  test('removal changes no kept rule', () => {
    const live =
      '.live{-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}.link:hover{-webkit-text-decoration-color:red;text-decoration-color:red}';
    const media =
      '@media (min-width:1px){.live{-webkit-text-decoration:underline;text-decoration:underline}}';
    const css = `${live}.dead{-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}.dead:after{content:"}{"}@media (min-width:1px){.dead{color:red}.live{-webkit-text-decoration:underline;text-decoration:underline}}@supports (display:grid){.dead{display:grid}}.u{content:"}"}`;
    expect(removeComponentRules(css, new Set(['dead'])).css).toBe(
      `${live}${media}.u{content:"}"}`
    );
    for (const declared of [
      '.dead{color:green}@charset "iso-8859-1";.live:after{content:"é"}\n',
      '\uFEFF.dead{color:red}.é{color:#00f}',
    ]) {
      const { css: out, refused } = removeComponentRules(
        declared,
        new Set(['dead'])
      );
      expect(out).toBeNull();
      expect(refused).toMatch(/encoding/);
    }
    expect(
      removeComponentRules(
        '.dead{color:red}.live:after{content:"@charset"}',
        new Set(['dead'])
      ).css
    ).toBe('.live:after{content:"@charset"}');
    const joined = removeComponentRules(
      '.live{a:1;.dead{b:2}c:3}',
      new Set(['dead'])
    );
    expect(joined.css).toBeNull();
    expect(joined.refused).toMatch(/would change a rule it keeps/);
  });
});

describe('removeComponentRules over nested rules', () => {
  test('a style rule goes only with every rule nested in it', () => {
    const classes = new Set(['dead', 'gone']);
    const keep = [
      ':is(.dead,.gone){:not(&){color:red}}',
      '.dead{:is(&,.live){color:red}}',
      '@media (min-width:1px){.dead{:not(&){color:red}}}',
    ];
    for (const css of keep) {
      const { css: out, went, kept } = removeComponentRules(css, classes);
      expect(out).toBeNull();
      expect(went.size).toBe(0);
      expect(kept.get('dead')).toBe('nested');
    }
    const layered = removeComponentRules(
      ':is(.dead,.gone){@layer first{color:red}}@media (min-width:1px){.dead{@layer third{color:red}}}@layer second{.live{color:#00f}}@layer first{.live{color:red}}',
      classes
    ).css;
    expect(layered).toBeNull();
    const { css: out, went } = removeComponentRules(
      '@media (min-width:2px){.dead{color:red;&:hover{color:#00f}& .gone{color:red}@media (min-width:1px){color:green}}}.live{color:red}',
      classes
    );
    expect(out).toBe('.live{color:red}');
    expect([...went].sort()).toEqual(['dead', 'gone']);
  });
});

describe('removeComponentRules over a sheet it reads in part', () => {
  const live = Array.from(
    { length: 40 },
    (_, index) => `.live${index}{color:red}`
  ).join('');
  const dead = new Set(['dead']);

  test('a grouping rule keeps the rules removal leaves in it', () => {
    const css = `${live}@media (min-width:1px){.live{color:red}.dead{color:red}${live}}@media (min-width:2px){.dead{color:red}}`;
    expect(removeComponentRules(css, dead).css).toBe(
      `${live}@media (min-width:1px){.live{color:red}${live}}`
    );
  });

  test('a comment between the dot and a removed class hides it from no rule', () => {
    const css = `${live}./**/dead,.live{color:red}./**/dead{color:red}`;
    const { css: out, went } = removeComponentRules(css, dead);
    expect(out).toBe(`${live}.live{color:red}`);
    expect([...went]).toEqual(['dead']);
  });

  test('a cut after non-ASCII text lands on its rule', () => {
    const css = `${live}.live{content:"é😀中"}.dead{color:red}.live{color:#00f}`;
    expect(removeComponentRules(css, dead).css).toBe(
      `${live}.live{content:"é😀中"}.live{color:#00f}`
    );
  });
});

describe('unbundledComponents', () => {
  test('keeps what the output names or staticCss declares', () => {
    const components = {
      'a::Shipped': component('Shipped', 'c-shipped'),
      'a::Derived': component('Derived', 'c-derived'),
      'a::Forced': component('Forced', 'c-forced'),
      'a::Gone': component('Gone', 'c-gone'),
    };
    const shipped = shippedClasses(
      ['z(Tag,"c-shipped",{}); x=`${"c-derived--size-sm"}`'],
      Object.values(components).map((c) => c.class_name)
    );
    const removed = unbundledComponents(
      components,
      shipped,
      new Set(['Forced'])
    );
    expect([...removed.keys()]).toEqual(['a::Gone']);
  });

  test('drops a base used only through .extend() unless the output carries its class', () => {
    const components = {
      'a::Base': component('Base', 'c-base'),
      'a::Leaf': component('Leaf', 'c-leaf', 'a::Base'),
      'a::Deeper': component('Deeper', 'c-deeper', 'a::Leaf'),
    };
    const css =
      '@layer anm-base{.c-base{color:red}.c-leaf{color:red;padding:1px}.c-deeper{color:red;padding:1px;margin:2px}}' +
      '@layer anm-variants{.c-base--tone-b{color:blue}.c-leaf--tone-b{color:blue}.c-deeper--tone-b{color:blue}}';
    const classes = Object.values(components).map((c) => c.class_name);
    const removal = (output: string) => {
      const removed = unbundledComponents(
        components,
        shippedClasses([output], classes),
        new Set()
      );
      return {
        removed: [...removed.keys()],
        css: removeComponentRules(css, new Set(removed.values())).css,
      };
    };
    expect(removal('z("span","c-deeper",{})')).toEqual({
      removed: ['a::Base', 'a::Leaf'],
      css: '@layer anm-base{.c-deeper{color:red;padding:1px;margin:2px}}@layer anm-variants{.c-deeper--tone-b{color:blue}}',
    });
    expect(removal('z("div","c-base",{}); z(Base,"c-deeper",{})')).toEqual({
      removed: ['a::Leaf'],
      css: '@layer anm-base{.c-base{color:red}.c-deeper{color:red;padding:1px;margin:2px}}@layer anm-variants{.c-base--tone-b{color:blue}.c-deeper--tone-b{color:blue}}',
    });
  });
});

describe('unbundledComponents by class', () => {
  test('a class any kept component owns is never removed', () => {
    const components = {
      'one::Forced': component('Forced', 'c-shared'),
      'two::Copy': component('Copy', 'c-shared'),
      'a::Gone': component('Gone', 'c-gone'),
    };
    const removed = unbundledComponents(
      components,
      new Set(),
      new Set(['Forced'])
    );
    expect([...removed.keys()]).toEqual(['a::Gone']);
  });
});

describe('shippedClasses', () => {
  test('removal keeps any candidate whose literal it cannot prove absent', () => {
    const names = [
      'animus-Café-a20deb9c',
      'animus-$Box-5ad1e15c',
      'animus-Inside-11111111',
      'animus-Gone-22222222',
    ];
    const shipped = shippedClasses(
      ['x="xanimus-Inside-11111111z"; y=`animus-Caf\\u00e9-a20deb9c`'],
      names
    );
    expect([...shipped].sort()).toEqual(
      [
        'animus-$Box-5ad1e15c',
        'animus-Café-a20deb9c',
        'animus-Inside-11111111',
      ].sort()
    );
  });
});

describe('outputEvidence', () => {
  test('every output text and decoded data URL is evidence, and unreadable data keeps everything', () => {
    const inner = Buffer.from('{"className":"c-nested"}').toString('base64');
    const json = Buffer.from(
      `{"className":"c-json","more":"data:application/json;base64,${inner}"}`
    ).toString('base64');
    const { texts, unreadable } = outputEvidence(
      [
        {
          fileName: 'assets/index.js',
          code: `fetch("data:application/json;base64,${json}")`,
        },
        {
          fileName: 'assets/classes.json',
          bytes: Buffer.from('{"className":"c-asset"}'),
        },
        {
          fileName: 'assets/page.html',
          code: '<a href="data:text/plain,c-percent%2Dx">',
        },
        { fileName: 'assets/animus-components.css', code: '.c-skipped{}' },
        { fileName: 'assets/logo.png', bytes: new Uint8Array([0xff, 0xfe]) },
      ],
      new Set(['assets/animus-components.css'])
    );
    expect(unreadable).toBeNull();
    expect(
      outputEvidence(
        [
          {
            fileName: 'a.js',
            code: 'x=`data:text/html;charset=UTF-8;base64,${ya}`;y=`data:application/json;base64,${zb}`',
          },
        ],
        new Set()
      ).unreadable
    ).toBeNull();
    const all = texts.map(({ text }) => text).join('\n');
    for (const name of ['c-json', 'c-nested', 'c-asset', 'c-percent-x']) {
      expect(all).toContain(name);
    }
    expect(all).not.toContain('c-skipped');
    expect(
      outputEvidence(
        [
          {
            fileName: 'assets/blob.bin',
            bytes: new Uint8Array([0xff, 0xfe]),
          },
        ],
        new Set()
      ).unreadable
    ).toBe('assets/blob.bin');
    expect(
      outputEvidence(
        [
          {
            fileName: 'a.js',
            code: `x="data:application/octet-stream;base64,${Buffer.from([0xff, 0xfe]).toString('base64')}"`,
          },
        ],
        new Set()
      ).unreadable
    ).toBe('a data URL in a.js');
  });
});
