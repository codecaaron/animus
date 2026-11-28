import { createTheme } from '@animus-ui/core';
import { fromDTCG, toDTCG } from '@animus-ui/core/dtcg';

import type { Assert, Equal } from '../../../react/types/published/guards';
import type { Scale } from '@animus-ui/core';
import type { DTCGDocument } from '@animus-ui/core/dtcg';

const srgb = { colorSpace: 'srgb', components: [0, 0, 0] } as const;

const imported = fromDTCG({
  version: '2025.10',
  sets: {
    base: {
      sources: [
        {
          colors: {
            $type: 'color',
            ink: { $value: srgb },
            brand: { 600: { $value: srgb }, 100: { $value: srgb } },
            accent: {
              $root: { $value: srgb },
              soft: { $value: '{colors.brand.100}' },
            },
          },
          space: {
            $type: 'dimension',
            4: { $value: { value: 4, unit: 'px' } },
            gutter: { $value: '{space.4}' },
          },
          weights: { bold: { $type: 'fontWeight', $value: 700 } },
          type: {
            body: {
              $value: {
                fontFamily: 'Inter',
                fontSize: '{space.4}',
                fontWeight: '{weights.bold}',
                letterSpacing: { value: 0, unit: 'px' },
                lineHeight: 1.5,
              },
              $type: 'typography',
            },
            title: { $root: { $value: '{type.body}' } },
          },
          breakpoints: {
            sm: { $type: 'dimension', $value: { value: 640, unit: 'px' } },
          },
        },
      ],
    },
  },
  modifiers: {
    theme: {
      contexts: {
        light: [
          {
            colors: {
              fg: { $type: 'color', $value: '{colors.ink}' },
              surface: {
                $root: { $type: 'color', $value: '{colors.brand.100}' },
              },
            },
          },
        ],
        dark: [
          {
            colors: {
              fg: { $type: 'color', $value: '{colors.brand.600}' },
              surface: { $root: { $type: 'color', $value: '{colors.ink}' } },
            },
          },
        ],
      },
      default: 'light',
    },
  },
  resolutionOrder: [{ $ref: '#/sets/base' }, { $ref: '#/modifiers/theme' }],
});
const built = imported.build();

export const modeOnPalette = imported.addColorModes('light', {
  light: { line: 'ink' },
  dark: { line: 'brand.600' },
});
export const modeOnModeAlias = imported.addColorModes('light', {
  // @ts-expect-error
  light: { line: 'fg' },
  dark: { line: 'ink' },
});

const handWritten = createTheme()
  .addBreakpoints({ sm: 640 })
  .addColors({
    ink: '#000',
    brand: { 600: '#000', 100: '#000' },
    accent: { _: '#000', soft: '#000' },
  })
  .addColorModes('light', {
    light: { fg: 'ink', surface: { _: 'brand.100' } },
    dark: { fg: 'brand.600', surface: { _: 'ink' } },
  })
  .build();

const exported = toDTCG(built);

export type _Inferred = [
  Assert<
    Equal<
      keyof typeof built.colors,
      | 'ink'
      | 'brand.600'
      | 'brand.100'
      | 'accent._'
      | 'accent.soft'
      | 'fg'
      | 'surface'
    >
  >,
  Assert<Equal<keyof typeof built.colors, keyof typeof handWritten.colors>>,
  Assert<Equal<keyof typeof built.space, 4 | 'gutter'>>,
  Assert<Equal<typeof built.weights.bold, number>>,
  Assert<Equal<keyof typeof built.__declarationScales.type, 'body' | 'title'>>,
  Assert<Equal<typeof built.breakpoints, { sm: number }>>,
  Assert<
    Equal<typeof built.__emitted, { colors: true; space: true; weights: true }>
  >,
  Assert<Equal<typeof exported, DTCGDocument>>,
];

export const refs = [
  built.varRef('colors.brand.600'),
  built.varRef('colors.accent'),
  built.varRef('colors.fg'),
  built.varRef('space.gutter'),
];

// @ts-expect-error
export const unknownToken = built.varRef('colors.brand.700');
// @ts-expect-error
export const unknownScale = built.varRef('sizes.4');

declare const json: {
  colors: {
    $type: string;
    red: { $value: { colorSpace: string; components: number[] } };
  };
  space: { $type: string; s: { $value: { value: number; unit: string } } };
  ratios: { golden: { $type: string; $value: number } };
  type: {
    body: {
      $type: string;
      $value: {
        fontFamily: string;
        fontSize: string;
        fontWeight: number;
        letterSpacing: string;
        lineHeight: number;
      };
    };
  };
};
const fromJson = fromDTCG(json).build();

export type _Widened = [
  Assert<Equal<keyof typeof fromJson.colors, 'red'>>,
  Assert<Equal<keyof typeof fromJson.space, 's'>>,
  Assert<Equal<typeof fromJson.ratios.golden, string | number>>,
  Assert<Equal<keyof typeof fromJson.__declarationScales, 'type'>>,
  Assert<Equal<keyof typeof fromJson.__declarationScales.type, 'body'>>,
  Assert<
    Equal<
      typeof fromJson.__emitted,
      { colors: true; space: true; ratios: true }
    >
  >,
];

export const jsonRef = fromJson.varRef('colors.red');
// @ts-expect-error
export const jsonUnknownRef = fromJson.varRef('colors.blue');

type ColorProp = Scale<{ property: 'color'; scale: 'colors' }, typeof built>;

export const brand: ColorProp = 'brand.600';
export const mode: ColorProp = 'surface';
// @ts-expect-error
export const missing: ColorProp = 'brand.700';
