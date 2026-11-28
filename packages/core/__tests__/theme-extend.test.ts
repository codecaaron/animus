import { describe, expect, it } from 'vitest';

import { createTheme } from '../src';

const breakpoints = { sm: 768 } as const;

describe('ThemeBuilder extend() conflicts', () => {
  it('sibling themes defining one path divergently fail loud naming both sources, order-independent', () => {
    const kitA = createTheme()
      .addBreakpoints(breakpoints)
      .addColors({ primary: '#ff2800' })
      .build();
    const kitB = createTheme()
      .addBreakpoints(breakpoints)
      .addColors({ primary: '#7c3aed' })
      .build();

    expect(() => createTheme().extend(kitA).extend(kitB)).toThrow(
      /path 'colors\.primary' is defined divergently by extended theme #1 \("#ff2800"\) and extended theme #2 \("#7c3aed"\)/
    );
    expect(() => createTheme().extend(kitB).extend(kitA)).toThrow(
      /path 'colors\.primary'.*extended theme #1.*extended theme #2/s
    );
  });

  it('sibling branch-vs-leaf structural divergence fails loud naming both sources, order-independent', () => {
    const leafKit = createTheme()
      .addBreakpoints(breakpoints)
      .addColors({ primary: '#ff2800' })
      .build();
    const branchKit = createTheme()
      .addBreakpoints(breakpoints)
      .addColors({ primary: { 500: '#7c3aed' } })
      .build();

    expect(() => createTheme().extend(leafKit).extend(branchKit)).toThrow(
      /path 'colors\.primary' is defined divergently by extended theme #1 \(a leaf value\) and extended theme #2 \(a nested branch\)/
    );
    expect(() => createTheme().extend(branchKit).extend(leafKit)).toThrow(
      /path 'colors\.primary' is defined divergently by extended theme #1 \(a nested branch\) and extended theme #2 \(a leaf value\)/
    );
  });

  it('coalesces sibling paths with equal values silently', () => {
    const makeKit = () =>
      createTheme()
        .addBreakpoints(breakpoints)
        .addColors({ primary: '#ff2800' })
        .build();
    const merged = createTheme().extend(makeKit()).extend(makeKit()).build();
    expect(merged.colors.primary).toBe('#ff2800');
  });

  it('rejects divergent registrations for one contextual variable', () => {
    const buildSource = (inherits: boolean) =>
      createTheme()
        .addBreakpoints(breakpoints)
        .addScale({ name: 'space', values: { sm: '4px' } })
        .declareContextualVars(
          { space: ['gap'] },
          { gap: { syntax: '<length>', inherits, initialValue: '0px' } }
        )
        .build();

    expect(() =>
      createTheme().extend(buildSource(true)).extend(buildSource(false))
    ).toThrow(/contextual variable 'gap'.*divergent/);
  });
});
