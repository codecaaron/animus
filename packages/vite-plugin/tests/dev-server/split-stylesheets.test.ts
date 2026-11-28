import { build } from 'vite-plus';
import { describe, expect, it } from 'vitest';

import { animusExtract } from '../../src/index';
import { createDevFixture } from './fixture';

import type { StylesheetDelivery } from '../../src/index';
import type { InlineConfig } from 'vite-plus';

interface BuildOutput {
  output: Array<{ fileName: string; source?: unknown; code?: string }>;
}

function appWithOwnCss() {
  const app = createDevFixture();
  app.write('src/before.css', ':root{--color-brand-500:blue}\n');
  app.write('src/after.css', '.after{color:green}\n');
  app.write(
    'src/main.ts',
    "import './before.css';\nimport { Button } from './Button';\nimport { Sentinel } from './Sentinel';\nimport './after.css';\n\nexport const roots = [Button, Sentinel];\n"
  );
  return app;
}

async function buildApp(
  root: string,
  stylesheets: StylesheetDelivery,
  config: InlineConfig = {}
): Promise<{ html: string; linked: string[]; output: BuildOutput['output'] }> {
  const { output } = (await build({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [animusExtract({ system: './src/ds.ts', stylesheets })],
    build: { write: false, cssMinify: false },
    ...config,
  })) as BuildOutput;
  const html = String(
    output.find((file) => file.fileName === 'index.html')?.source
  );
  const linked = [
    ...html.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g),
  ].map(([, href]) => href!);
  return { html, linked, output };
}

describe("stylesheets: 'split'", () => {
  it('links the slices where the single sheet sat among the app CSS', async () => {
    const app = appWithOwnCss();
    try {
      const sheets = (built: Awaited<ReturnType<typeof buildApp>>) =>
        built.linked
          .map((href) =>
            String(
              built.output.find((file) => `/${file.fileName}` === href)?.source
            )
          )
          .join('')
          .replace(/\n/g, '');
      const single = await buildApp(app.root, 'single');
      const split = await buildApp(app.root, 'split');
      expect(
        split.linked.map((href) => /animus-([a-z]+)-/.exec(href)?.[1] ?? 'app')
      ).toEqual(['app', 'foundation', 'components', 'utilities', 'app']);
      expect(split.html.indexOf('data-animus-layers')).toBeLessThan(
        split.html.indexOf('rel="stylesheet"')
      );
      expect(sheets(split)).toBe(sheets(single));
      expect(split.output.map((file) => file.fileName)).not.toContainEqual(
        expect.stringMatching(/animus-[a-z]+-.*\.js$/)
      );
    } finally {
      app.dispose();
    }
  });

  it('emits no empty file where the stylesheet has its chunk alone', async () => {
    const app = createDevFixture();
    try {
      app.write(
        'other.html',
        '<!doctype html><html><body><script type="module" src="/src/other.ts"></script></body></html>\n'
      );
      app.write('src/other.ts', "export { Button } from './Button';\n");
      const { output } = await buildApp(app.root, 'split', {
        base: './',
        build: {
          write: false,
          cssMinify: false,
          manifest: true,
          ssrManifest: true,
          rolldownOptions: { input: ['index.html', 'other.html'] },
        },
      });
      const sheets = output.filter((file) => file.fileName.endsWith('.css'));
      expect(sheets.filter((file) => String(file.source) === '')).toEqual([]);
      const emitted = new Set(sheets.map((file) => file.fileName));
      const slices = sheets
        .map((file) => file.fileName)
        .filter((name) => /animus-/.test(name));
      expect(slices).toHaveLength(3);
      for (const name of ['.vite/manifest.json', '.vite/ssr-manifest.json']) {
        const source = output.find((file) => file.fileName === name)?.source;
        const manifest = JSON.parse(String(source)) as Record<
          string,
          string[] | { file: string; css?: string[] }
        >;
        const named = Object.values(manifest)
          .flatMap((entry) =>
            Array.isArray(entry) ? entry : [entry.file, ...(entry.css ?? [])]
          )
          .filter((url) => url.endsWith('.css'))
          .map((url) => url.replace(/^\.\//, ''));
        expect(named).toEqual(expect.arrayContaining(slices));
        expect(named.filter((file) => !emitted.has(file))).toEqual([]);
      }
    } finally {
      app.dispose();
    }
  });

  it("keeps every file a lazy chunk's preload list names", async () => {
    const app = createDevFixture();
    try {
      app.write(
        'src/main.ts',
        "import { Button } from './Button';\n\nexport const roots = [Button];\ndocument.addEventListener('click', () => import('./Route').then((route) => route.open()));\n"
      );
      app.write(
        'src/Route.ts',
        "export const open = () => import('./Page');\n"
      );
      app.write('src/Page.ts', "export { Button } from './Button';\n");
      const { output } = await buildApp(app.root, 'split', {
        experimental: {
          renderBuiltUrl: (fileName) => `/${encodeURI(fileName)}`,
        },
        build: {
          write: false,
          cssMinify: false,
          rolldownOptions: {
            output: { assetFileNames: 'assets/é-[name]-[hash][extname]' },
          },
        },
      });
      const emitted = new Set(output.map((file) => file.fileName));
      const preloaded = output.flatMap((file) => {
        const list = /m\.f=(\[[^\]]*\])/.exec(file.code ?? '')?.[1];
        return list ? (JSON.parse(list) as string[]) : [];
      });
      expect(preloaded.filter((url) => url.endsWith('.css'))).not.toEqual([]);
      expect(
        preloaded.filter((url) => !emitted.has(decodeURI(url).slice(1)))
      ).toEqual([]);
    } finally {
      app.dispose();
    }
  });

  it('links the slices at the URLs renderBuiltUrl gives', async () => {
    const app = appWithOwnCss();
    try {
      const { linked } = await buildApp(app.root, 'split', {
        base: '/app/',
        experimental: {
          renderBuiltUrl: (fileName, { hostType }) =>
            hostType === 'html' ? `https://cdn.example/${fileName}` : undefined,
        },
      });
      expect(linked).toHaveLength(5);
      for (const href of linked) {
        expect(href).toMatch(/^https:\/\/cdn\.example\/assets\//);
      }
    } finally {
      app.dispose();
    }
  });
});
