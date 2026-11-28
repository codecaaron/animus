import { dirname, join, normalize } from 'node:path';
import { describe, expect, test } from 'vitest';

import { compileUnit } from '../src';

import type { CompileOptions } from '../src';

function compile(
  files: Record<string, string>,
  root: string,
  options: Partial<CompileOptions> = {}
) {
  return compileUnit([root], {
    layer: 'vendor',
    order: ['vendor', 'app'],
    resolve: (specifier, importer) => {
      const file = normalize(join(dirname(importer), specifier));
      return file in files ? file : null;
    },
    read: (file) => files[file]!,
    ...options,
  });
}

const flat = (css: string) =>
  css
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};])\s*/g, '$1')
    .trim();

describe('compileUnit', () => {
  test('decides each file on its own', async () => {
    const files = {
      '/p/root.css':
        '@import "./out.css" layer(x);\n@import "./sibling.css";\n.root{color:red}\n',
      '/p/out.css': '@import "./child.css";\n.out{color:green}\n',
      '/p/child.css': '.child{color:blue}\n',
      '/p/sibling.css': '.sibling{color:gray}\n',
    };
    const unit = await compile(files, '/p/root.css', {
      quarantined: (file) => file !== '/p/out.css',
    });
    expect(flat(unit.css)).toBe(
      flat(`@layer vendor, app;
        @layer vendor{@layer x{.child{color:blue}}}
        @layer x{.out{color:green}}
        @layer vendor{.sibling{color:gray}}
        @layer vendor{.root{color:red}}`)
    );
    expect(unit.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'layergate.opt-out', file: '/p/out.css' })
    );
  });

  test('keeps an anonymous import layer its own', async () => {
    const files = {
      '/p/root.css': '@import "./a.css" layer;\n@import "./a.css" layer;\n',
      '/p/a.css': '.a{display:inline}\n',
    };
    const first = await compile(files, '/p/root.css');
    const names = [
      ...first.css.matchAll(/@layer (layergate-anonymous-[0-9a-f]+)/g),
    ].map((match) => match[1]);
    expect(names).toHaveLength(2);
    expect(new Set(names).size).toBe(2);
    expect((await compile(files, '/p/root.css')).css).toBe(first.css);
  });

  test('reads escaped at-keywords by meaning', async () => {
    const files = {
      '/p/root.css':
        '@l\\61yer one, two;\n@\\69mport "./a.css";\n.r{color:red}\n',
      '/p/a.css': '.a{color:blue}\n',
    };
    const unit = await compile(files, '/p/root.css');
    expect(flat(unit.css)).toBe(
      flat(`@layer vendor, app;
        @layer vendor{@l\\61yer one, two;}
        @layer vendor{.a{color:blue}}
        @layer vendor{.r{color:red}}`)
    );
  });

  test('keeps text as written and rebases relative URLs', async () => {
    const files = {
      '/p/css/root.css':
        '@import "../parts/grid.css";\n.r { background: url(img/r.png) ; color : RED !important }\n',
      '/p/parts/grid.css':
        '.g{background:url(../img/a.png?v=1#x);src:url("./f.woff2");mask:image-set("m.png" 1x);b:url(/abs.png);c:url(data:x);d:url(https://e/x.png)}\n',
    };
    const unit = await compile(files, '/p/css/root.css');
    expect(unit.css).toContain(
      '.r { background: url(img/r.png) ; color : RED !important }'
    );
    expect(unit.css).toContain(
      '.g{background:url(../img/a.png?v=1#x);src:url("../parts/f.woff2");mask:image-set("../parts/m.png" 1x);b:url(/abs.png);c:url(data:x);d:url(https://e/x.png)}'
    );
  });

  test('wraps an import in its conditions', async () => {
    const files = {
      '/p/root.css':
        '@import url("./c.css") layer(named.inner) supports(display: grid) screen and (min-width: 10px);\n',
      '/p/c.css': '.c{display:grid}\n',
    };
    const unit = await compile(files, '/p/root.css');
    expect(flat(unit.css)).toBe(
      flat(`@layer vendor, app;
        @layer vendor{@media screen and (min-width: 10px){@supports (display: grid){@layer named.inner{.c{display:grid}}}}}`)
    );
  });

  test('hoists a remote import into its layer, keeping layer order', async () => {
    const unit = await compile(
      {
        '/p/root.css':
          '@import "./a.css" layer(first);\n@import "https://fonts.example/f.css" layer(second) print;\n.r{color:red}\n',
        '/p/a.css': '.a{color:blue}\n',
      },
      '/p/root.css'
    );
    expect(unit.css.split('\n').slice(0, 3)).toEqual([
      '@layer vendor, app;',
      '@layer vendor, vendor.first, vendor.second;',
      '@import url("https://fonts.example/f.css") layer(vendor.second) print;',
    ]);
    expect(unit.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'layergate.remote' })
    );
  });

  test('keeps a layer statement between imports in source order', async () => {
    const unit = await compile(
      {
        '/p/root.css':
          '@import "./a.css" layer(first);\n@layer later;\n@import "./empty.css";\n@layer later { .x{color:blue} }\n',
        '/p/a.css': '.x{color:red}\n',
        '/p/empty.css': '\n',
      },
      '/p/root.css'
    );
    const first = unit.css.indexOf('@layer first {');
    const later = unit.css.indexOf('@layer later;');
    expect(first).toBeGreaterThan(-1);
    expect(first).toBeLessThan(later);
  });

  test('joins bare media conditions on a remote import', async () => {
    const unit = await compile(
      {
        '/p/root.css': '@import "./m.css" (min-width: 1px);\n',
        '/p/m.css': '@import "https://e/x.css" (max-width: 9px);\n',
      },
      '/p/root.css'
    );
    expect(unit.css).toContain(
      '@import url("https://e/x.css") layer(vendor) (min-width: 1px) and (max-width: 9px);'
    );
  });

  test('gives each import occurrence its own anonymous layer', async () => {
    const files = {
      '/p/root.css': '@import "./p1.css";\n@import "./p2.css";\n',
      '/p/p1.css': '@import "./mid.css";\n',
      '/p/p2.css': '@import "./mid.css";\n',
      '/p/mid.css': '@import "./leaf.css" layer;\n',
      '/p/leaf.css': '.leaf{color:red}\n',
    };
    const unit = await compile(files, '/p/root.css');
    const names = [
      ...unit.css.matchAll(/@layer (layergate-anonymous-[0-9a-f]+) \{/g),
    ].map((match) => match[1]);
    expect(names).toHaveLength(2);
    expect(new Set(names).size).toBe(2);
  });

  test('applies a repeated import at each occurrence', async () => {
    const unit = await compile(
      {
        '/p/root.css':
          '@import "./a.css";\n@import "./b.css";\n@import "./a.css";\n',
        '/p/a.css': '.x{color:red}\n',
        '/p/b.css': '.x{color:blue}\n',
      },
      '/p/root.css'
    );
    expect(unit.css.lastIndexOf('color:red')).toBeGreaterThan(
      unit.css.indexOf('color:blue')
    );
  });

  test('reads past a byte-order mark and reports an ignored import', async () => {
    const unit = await compile(
      {
        '/p/root.css':
          '\ufeff@import "./a.css";\n.r{color:red}\n@import "./late.css";\n',
        '/p/a.css': '.a{color:blue}\n',
      },
      '/p/root.css'
    );
    expect(unit.css).toContain('.a{color:blue}');
    expect(unit.css).not.toContain('\ufeff');
    expect(unit.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'layergate.ignored-import', line: 3 })
    );
  });

  test('reports important declarations and animations, and keeps them', async () => {
    const css =
      '.a{color:red ! IMPORTANT;animation:spin 1s}\n@-webkit-keyframes spin{to{opacity:0}}\n';
    const unit = await compile({ '/p/root.css': css }, '/p/root.css');
    expect(unit.css).toContain(css);
    expect(
      unit.diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.line])
    ).toEqual([
      ['layergate.important', 1],
      ['layergate.animation', 2],
      ['layergate.animation', 1],
    ]);
  });

  test('reports an import it cannot resolve', async () => {
    const unit = await compile(
      { '/p/root.css': '@import "./missing.css";\n' },
      '/p/root.css'
    );
    expect(unit.diagnostics).toContainEqual(
      expect.objectContaining({
        code: 'layergate.unresolved',
        severity: 'error',
        line: 1,
      })
    );
  });
});
