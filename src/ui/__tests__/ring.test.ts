// A .ts test has no JSX, and createElement's typing needs children among the props.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import { View } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { motion } from '../motion';
import { Ring, clampProgress, ringArcs } from '../ring';
import { palette } from '../theme';

const mockMotion = { reduced: false, springs: [] as [number, unknown][] };

/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
jest.mock('react-native-reanimated', () => ({
  ...require('react-native-reanimated/mock'),
  useReducedMotion: () => mockMotion.reduced,
  withSpring: (to: number, config: unknown) => {
    mockMotion.springs.push([to, config]);
    return to;
  },
}));
/* eslint-enable @typescript-eslint/no-require-imports */

beforeEach(() => {
  mockMotion.reduced = false;
  mockMotion.springs = [];
});

describe('ringArcs', () => {
  it('draws no arc at 0, one up to half way and two past it', () => {
    expect(ringArcs(0)).toEqual([]);
    expect(ringArcs(0.25)).toEqual([{ start: 0, sweep: 90 }]);
    expect(ringArcs(0.5)).toEqual([{ start: 0, sweep: 180 }]);
    expect(ringArcs(0.75)).toEqual([
      { start: 0, sweep: 180 },
      { start: 180, sweep: 90 },
    ]);
    expect(ringArcs(1)).toEqual([
      { start: 0, sweep: 180 },
      { start: 180, sweep: 180 },
    ]);
  });

  it('clamps progress to 0 to 1, and reads a non-number as 0', () => {
    expect(ringArcs(-0.5)).toEqual([]);
    expect(ringArcs(1.5)).toEqual(ringArcs(1));
    expect([-1, 2, NaN, Infinity].map(clampProgress)).toEqual([0, 1, 0, 1]);
  });
});

const ring = (progress: number, extra: object = {}) =>
  createElement(Ring, { progress, size: 100, width: 10, ...extra });

function render(progress: number, extra?: object): ReactTestRenderer {
  let tree: ReactTestRenderer | null = null;
  act(() => {
    tree = create(ring(progress, extra));
  });
  return tree!;
}

/** The degrees each drawn half is turned to, as the screen has them. */
function sweeps(tree: ReactTestRenderer): string[] {
  return tree.root
    .findAll((n) => n.type === View && n.props.testID === 'ring-arc')
    .map(
      (half) =>
        half
          .findAll((n) => n.type === View)
          .flatMap((n) => [n.props.style].flat(3))
          .filter((s) => s?.opacity !== undefined)
          .map((s) => (s.opacity === 0 ? 'none' : s.transform[0].rotate))[0],
    );
}

describe('Ring', () => {
  it('draws only its track at 0, then the arcs for its progress', () => {
    expect(sweeps(render(0))).toEqual([]);
    expect(sweeps(render(0.25))).toEqual(['90deg', 'none']);
    expect(sweeps(render(0.75))).toEqual(['180deg', '90deg']);
    expect(sweeps(render(3))).toEqual(['180deg', '180deg']);
  });

  it('takes its track and fill from the theme: fill and Fern unless told otherwise', () => {
    const colors = (extra?: object) =>
      render(0.5, extra)
        .root.findAll((n) => n.type === View)
        .flatMap((n) => [n.props.style].flat(3))
        .map((s) => s?.borderColor)
        .filter(Boolean);
    expect(new Set(colors())).toEqual(new Set([palette.fill, palette.done]));
    expect(new Set(colors({ track: palette.accentEdge }))).toEqual(
      new Set([palette.accentEdge, palette.done]),
    );
  });

  it('is read by the label its caller gives it, and is decoration without one', () => {
    const outer = (extra?: object) => render(0.5, extra).root.findAllByType(View)[0].props;
    expect(outer({ accessibilityLabel: '2 of 4 done' })).toMatchObject({
      accessible: true,
      accessibilityRole: 'image',
      accessibilityLabel: '2 of 4 done',
    });
    expect(outer()).toMatchObject({ accessible: false, 'aria-hidden': true });
  });

  it('opens settled and fills on the spring only when progress grows', () => {
    const tree = render(0.5);
    expect(mockMotion.springs).toEqual([]);
    act(() => tree.update(ring(0.75)));
    expect(mockMotion.springs).toEqual([[0.75, motion.spring]]);
    act(() => tree.update(ring(0.25)));
    expect(mockMotion.springs).toHaveLength(1);
  });

  it('shows the final state at once under Reduce Motion', () => {
    mockMotion.reduced = true;
    const tree = render(0.25);
    act(() => tree.update(ring(1)));
    act(() => tree.update(ring(1)));
    expect(mockMotion.springs).toEqual([]);
    expect(sweeps(tree)).toEqual(['180deg', '180deg']);
  });
});
