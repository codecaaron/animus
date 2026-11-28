import { describe, expect, it } from 'vitest';

import { createTheme } from '../src';
import { fromDTCG, toDTCG } from '../src/dtcg';

import type { DTCGObject } from '../src/dtcg';

const px = (value: number) => ({ value, unit: 'px' });
const rgb = (r: number, g: number, b: number, hex?: string) => ({
  colorSpace: 'srgb',
  components: [r / 255, g / 255, b / 255],
  hex:
    hex ?? `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`,
});

const tokens = {
  $description: 'Every supported DTCG type',
  colors: {
    $description: 'Palette',
    ink: { $type: 'color', $value: rgb(16, 16, 20) },
    shout: { $type: 'color', $value: rgb(255, 0, 170, '#FF00AA') },
    veil: {
      $type: 'color',
      $value: {
        colorSpace: 'srgb',
        components: [0, 0, 0],
        alpha: 0.2,
        hex: '#000000',
      },
    },
    mist: {
      $type: 'color',
      $value: {
        colorSpace: 'srgb',
        components: [0.1, 0.2, 0.3],
        hex: '#1a334d',
      },
    },
    sky: {
      $type: 'color',
      $value: { colorSpace: 'hsl', components: [210, 50, 40] },
    },
    glow: {
      $type: 'color',
      $value: { colorSpace: 'oklch', components: [0.7, 0.1, 'none'], alpha: 1 },
      $deprecated: 'Use colors.brand',
    },
    vivid: {
      $type: 'color',
      $value: {
        colorSpace: 'display-p3',
        components: [1, 0.5, 0],
        hex: '#ff8000',
      },
    },
    brand: {
      $root: { $type: 'color', $value: rgb(37, 99, 235) },
      soft: {
        $type: 'color',
        $value: '{colors.brand.$root}',
        $description: 'Tint',
      },
    },
  },
  space: {
    $extensions: {
      'com.github.codecaaron.animus': { emit: false },
      'org.example': { keep: [1, 2] },
    },
    '1': { $type: 'dimension', $value: px(4) },
    '4': { $type: 'dimension', $value: { value: 1.5, unit: 'rem' } },
    neg: { $type: 'dimension', $value: px(-2) },
  },
  fonts: {
    body: {
      $type: 'fontFamily',
      $value: ['Inter', 'Helvetica Neue', 'sans-serif'],
    },
    mono: { $type: 'fontFamily', $value: 'JetBrains Mono' },
  },
  weights: { bold: { $type: 'fontWeight', $value: 700 } },
  ratios: { golden: { $type: 'number', $value: 1.618 } },
  durations: {
    quick: { $type: 'duration', $value: { value: 120, unit: 'ms' } },
    slow: { $type: 'duration', $value: { value: 1.5, unit: 's' } },
  },
  easings: { standard: { $type: 'cubicBezier', $value: [0.4, 0, 0.2, 1] } },
  strokes: { dashed: { $type: 'strokeStyle', $value: 'dashed' } },
  shadows: {
    flat: {
      $type: 'shadow',
      $value: {
        color: '{colors.veil}',
        offsetX: px(0),
        offsetY: '{space.1}',
        blur: px(2),
        spread: px(0),
      },
    },
    layered: {
      $type: 'shadow',
      $value: [
        '{shadows.flat}',
        {
          color: {
            colorSpace: 'srgb',
            components: [0, 0, 0],
            alpha: 0.5,
            hex: '#000000',
          },
          offsetX: px(0),
          offsetY: px(1),
          blur: px(3),
          spread: px(-1),
          inset: true,
        },
      ],
    },
  },
  borders: {
    hairline: {
      $type: 'border',
      $value: {
        width: px(1),
        style: '{strokes.dashed}',
        color: '{colors.ink}',
      },
    },
  },
  transitions: {
    fade: {
      $type: 'transition',
      $value: {
        duration: '{durations.quick}',
        timingFunction: '{easings.standard}',
        delay: { value: 0, unit: 'ms' },
      },
    },
  },
  typography: {
    body: {
      $type: 'typography',
      $value: {
        fontFamily: '{fonts.body}',
        fontSize: '{space.4}',
        fontWeight: '{weights.bold}',
        letterSpacing: px(0),
        lineHeight: '{ratios.golden}',
      },
    },
    heading: {
      $root: {
        $type: 'typography',
        $value: {
          fontFamily: ['Georgia', 'serif'],
          fontSize: { value: 2, unit: 'rem' },
          fontWeight: 600,
          letterSpacing: { value: -0.02, unit: 'rem' },
          lineHeight: 1.2,
        },
      },
      small: {
        $type: 'typography',
        $value: {
          fontFamily: 'Georgia',
          fontSize: px(18),
          fontWeight: 600,
          letterSpacing: px(0),
          lineHeight: 1.3,
        },
        $extensions: { 'org.example': { figma: 'Heading/Small' } },
      },
    },
  },
  breakpoints: {
    sm: { $type: 'dimension', $value: px(640) },
    lg: { $type: 'dimension', $value: px(1024) },
  },
};

const document = tokens;

const themed = {
  name: 'Kit',
  version: '2025.10',
  sets: { foundation: { description: 'Base', sources: [document] } },
  modifiers: {
    scheme: {
      description: 'Color scheme',
      contexts: {
        paper: [
          {
            colors: {
              fg: { $type: 'color', $value: '{colors.ink}' },
              surface: {
                $root: { $type: 'color', $value: rgb(250, 250, 250) },
                raised: { $type: 'color', $value: '{colors.brand.$root}' },
              },
            },
          },
        ],
        night: [
          {
            colors: {
              fg: {
                $type: 'color',
                $value: rgb(250, 250, 250),
                $description: 'Night text',
              },
              surface: {
                $root: { $type: 'color', $value: '{colors.ink}' },
                raised: { $type: 'color', $value: '{colors.mist}' },
              },
            },
          },
        ],
      },
      default: 'paper',
      $extensions: {
        'com.github.codecaaron.animus': {
          systemPreference: { light: 'paper', dark: 'night' },
        },
      },
    },
  },
  resolutionOrder: [
    { $ref: '#/sets/foundation' },
    { $ref: '#/modifiers/scheme' },
  ],
};

const resolver = (
  base: DTCGObject[],
  contexts: { [context: string]: DTCGObject[] } = {},
  after: DTCGObject[] = []
) => ({
  version: '2025.10',
  sets: { base: { sources: base }, after: { sources: after } },
  modifiers: Object.keys(contexts).length > 0 ? { mode: { contexts } } : {},
  resolutionOrder: [
    { $ref: '#/sets/base' },
    ...(Object.keys(contexts).length > 0 ? [{ $ref: '#/modifiers/mode' }] : []),
    { $ref: '#/sets/after' },
  ],
});

const oklch = (components: number[], hex: string) => ({
  colorSpace: 'oklch',
  components,
  hex,
});

function snapshot(theme: ReturnType<ReturnType<typeof fromDTCG>['build']>) {
  return {
    data: { ...theme },
    manifest: theme.manifest,
    serialized: theme.serialize(),
    declarations: Object.getOwnPropertyDescriptor(theme, '__declarationScales')
      ?.value,
  };
}

describe('DTCG import and export', () => {
  it.each([
    ['a token document', document],
    ['a resolver document with color modes', themed],
  ])('round-trips %s without loss for every supported type', (_, source) => {
    const theme = fromDTCG(source).build();
    const exported = toDTCG(theme);
    expect(exported).toEqual(source);
    expect(snapshot(fromDTCG(exported).build())).toEqual(snapshot(theme));
  });

  it.each([
    [
      'shadows.sky',
      { shadows: { sky: { $type: 'gradient', $value: [] } } },
      /'shadows\.sky' is a gradient/,
    ],
    [
      'borders.dots',
      {
        borders: {
          dots: {
            $type: 'strokeStyle',
            $value: { dashArray: [px(1)], lineCap: 'round' },
          },
        },
      },
      /'borders\.dots' is a dash-array stroke style/,
    ],
    [
      'space.gap',
      {
        space: {
          gap: { $type: 'dimension', $value: { value: 1, unit: 'em' } },
        },
      },
      /'space\.gap' must be a dimension value/,
    ],
    [
      'space.gap',
      { space: { gap: { $value: px(1) } } },
      /'space\.gap' has no \$type/,
    ],
    [
      'colors.fg',
      { colors: { fg: { $type: 'color', $value: '{colors.missing}' } } },
      /'colors\.fg' aliases \{colors\.missing\}, which names no token/,
    ],
    [
      'colors.red, a token in one set and a group in a set after the modifier',
      resolver(
        [{ colors: { $type: 'color', red: { $value: rgb(255, 0, 0) } } }],
        { light: [{}] },
        [
          {
            colors: { red: { dark: { $type: 'color', $value: rgb(1, 0, 0) } } },
          },
        ]
      ),
      /'colors\.red' is a token in one source and a group in another/,
    ],
    [
      'colors.red, a token in the base and a group in a context',
      resolver(
        [{ colors: { $type: 'color', red: { $value: rgb(255, 0, 0) } } }],
        {
          light: [
            {
              colors: {
                red: { dark: { $type: 'color', $value: rgb(1, 0, 0) } },
              },
            },
          ],
          dark: [
            {
              colors: {
                red: { dark: { $type: 'color', $value: rgb(2, 0, 0) } },
              },
            },
          ],
        }
      ),
      /'colors\.red' is a token in one source and a group in another/,
    ],
    [
      'colors.red, a group in the base and a token in a context',
      resolver(
        [
          {
            colors: {
              $type: 'color',
              red: { dark: { $value: rgb(1, 0, 0) } },
            },
          },
        ],
        {
          light: [
            { colors: { red: { $type: 'color', $value: rgb(255, 0, 0) } } },
          ],
        }
      ),
      /'colors\.red' is a token in one source and a group in another/,
    ],
  ])('rejects %s, naming its path', (_, source, message) => {
    expect(() => fromDTCG(source)).toThrow(message);
  });

  it.each([
    [
      'from a group in an earlier source of the set',
      resolver([
        { colors: { $type: 'color', red: { $value: rgb(255, 0, 0) } } },
        { colors: { blue: { $value: rgb(0, 0, 255) } } },
      ]),
    ],
    [
      'from a group in a later source of the set',
      resolver([
        { colors: { red: { $value: rgb(255, 0, 0) } } },
        { colors: { $type: 'color', blue: { $value: rgb(0, 0, 255) } } },
      ]),
    ],
    [
      'from a group in a set before the one holding the token',
      resolver(
        [{ colors: { $type: 'color', red: { $value: rgb(255, 0, 0) } } }],
        {},
        [{ colors: { blue: { $value: rgb(0, 0, 255) } } }]
      ),
    ],
  ])('resolves an inherited $type %s', (_, source) => {
    expect(fromDTCG(source).build()).toMatchObject({
      colors: { red: '#ff0000', blue: '#0000ff' },
    });
  });

  it('resolves the $type of a token a context adds to a base group', () => {
    const theme = fromDTCG(
      resolver(
        [{ colors: { $type: 'color', red: { $value: rgb(255, 0, 0) } } }],
        {
          light: [{ colors: { fg: { $value: rgb(0, 0, 255) } } }],
          dark: [{ colors: { fg: { $value: '{colors.red}' } } }],
        }
      )
    ).build();
    expect(theme).toMatchObject({
      modes: { light: { fg: '#0000ff' }, dark: { fg: 'red' } },
    });
  });

  it.each([
    [
      'a color',
      {
        colors: {
          $type: 'color',
          brand: { $value: oklch([0.7, 0.1, 200], '#12a4b0') },
        },
      },
      { name: 'colors', values: { brand: 'oklch(0.3 0.2 30)' } },
      {
        colors: {
          brand: {
            $type: 'color',
            $value: { colorSpace: 'oklch', components: [0.3, 0.2, 30] },
          },
        },
      },
    ],
    [
      'a shadow color',
      {
        shadows: {
          lift: {
            $type: 'shadow',
            $value: {
              color: oklch([0.7, 0.1, 200], '#12a4b0'),
              offsetX: px(0),
              offsetY: px(1),
              blur: px(2),
              spread: px(0),
            },
          },
        },
      },
      {
        name: 'shadows',
        values: { lift: '0px 1px 2px 0px oklch(0.3 0.2 30)' },
      },
      {
        shadows: {
          lift: {
            $type: 'shadow',
            $value: {
              offsetX: px(0),
              offsetY: px(1),
              blur: px(2),
              spread: px(0),
              color: { colorSpace: 'oklch', components: [0.3, 0.2, 30] },
            },
          },
        },
      },
    ],
    [
      'a shadow whose color is unchanged',
      {
        shadows: {
          lift: {
            $type: 'shadow',
            $value: {
              color: oklch([0.7, 0.1, 200], '#12a4b0'),
              offsetX: px(0),
              offsetY: px(1),
              blur: px(2),
              spread: px(0),
            },
          },
        },
      },
      {
        name: 'shadows',
        values: { lift: '0px 4px 2px 0px oklch(0.7 0.1 200)' },
      },
      {
        shadows: {
          lift: {
            $type: 'shadow',
            $value: {
              offsetX: px(0),
              offsetY: px(4),
              blur: px(2),
              spread: px(0),
              color: oklch([0.7, 0.1, 200], '#12a4b0'),
            },
          },
        },
      },
    ],
  ])(
    'exports the hex fallback of %s only while its value is the one imported',
    (_, source, scale, expected) => {
      const theme = fromDTCG(source)
        .addScale({
          name: scale.name,
          values: scale.values as { [key: string]: string },
          emit: true,
        })
        .build();
      expect(toDTCG(theme)).toEqual(expected);
    }
  );

  it('types a token by its alias target once its value becomes an alias', () => {
    const theme = fromDTCG({
      space: { $type: 'dimension', 4: { $value: px(4) } },
      ratios: { $type: 'number', golden: { $value: 1.618 } },
    })
      .addScale({ name: 'ratios', values: { golden: '{space.4}' }, emit: true })
      .build();
    expect(toDTCG(theme)).toEqual({
      space: { 4: { $type: 'dimension', $value: px(4) } },
      ratios: { golden: { $type: 'dimension', $value: '{space.4}' } },
    });
  });

  it.each([
    [
      'a one-layer shadow list',
      {
        shadows: {
          lift: {
            $type: 'shadow',
            $value: [
              {
                color: oklch([0.5, 0.1, 200], '#336699'),
                offsetX: px(0),
                offsetY: px(1),
                blur: px(2),
                spread: px(0),
              },
            ],
          },
        },
      },
    ],
    [
      'a typography group holding only $root',
      {
        type: {
          title: {
            $description: 'Titles',
            $root: {
              $type: 'typography',
              $value: {
                fontFamily: 'Georgia',
                fontSize: px(24),
                fontWeight: 600,
                letterSpacing: px(0),
                lineHeight: 1.2,
              },
            },
          },
        },
      },
    ],
  ])('round-trips %s', (_, source) => {
    expect(toDTCG(fromDTCG(source).build())).toEqual(source);
  });

  it.each([
    [
      'space.s',
      createTheme().addScale({
        name: 'space',
        values: { s: '10PX' },
        emit: true,
      }),
      /'space\.s' holds "10PX", which has no DTCG type/,
    ],
    [
      'colors.veil',
      createTheme().addColors({ veil: 'oklch(0.5 0.1 200 / 1.5)' }),
      /'colors\.veil' "oklch\(0\.5 0\.1 200 \/ 1\.5\)" has alpha 1\.5/,
    ],
    [
      'colors.haze',
      createTheme().addColors({ haze: 'rgb(0 0 0 / 150%)' }),
      /'colors\.haze' "rgb\(0 0 0 \/ 150%\)" has alpha 1\.5/,
    ],
    [
      'easings.out',
      createTheme().addScale({
        name: 'easings',
        values: { out: 'cubic-bezier(1.2, 0, 0.2, 1)' },
        emit: true,
      }),
      /'easings\.out' "cubic-bezier\(1\.2, 0, 0\.2, 1\)" has an x outside 0 to 1/,
    ],
  ])('refuses to export %s, which would not import', (_, builder, message) => {
    expect(() => toDTCG(builder.build())).toThrow(message);
  });
});
