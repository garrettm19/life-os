// A .ts test has no JSX, and createElement's typing needs children among the props.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import { View } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { motion } from '../motion';
import { Ring, clampProgress, ringArcs } from '../ring';
import { palette } from '../theme';

const mockMotion = {
  reduced: false,
  springs: [] as [number, unknown][],
  ends: [] as (((finished: boolean) => void) | undefined)[],
};

jest.mock('react-native-worklets', () =>
  jest.requireActual('react-native-worklets/lib/module/mock'),
);
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<object>('react-native-reanimated/mock'),
  useReducedMotion: () => mockMotion.reduced,
  withSpring: (to: number, config: unknown, end?: (finished: boolean) => void) => {
    mockMotion.springs.push([to, config]);
    mockMotion.ends.push(end);
    return to;
  },
}));

beforeEach(() => {
  mockMotion.reduced = false;
  mockMotion.springs = [];
  mockMotion.ends = [];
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

  /** Ends the last spring, and lets the call back to React arrive. */
  const end = (finished: boolean) => act(async () => mockMotion.ends.at(-1)!(finished));

  it('says it has closed only when the spring that closes it finishes', async () => {
    const onClosed = jest.fn();
    const tree = render(0.5, { onClosed });
    act(() => tree.update(ring(1, { onClosed })));
    // Clamped, so the spring ends as the arc first reaches full instead of swinging on.
    expect(mockMotion.springs).toEqual([[1, { ...motion.spring, overshootClamping: true }]]);
    expect(onClosed).not.toHaveBeenCalled();
    await end(true);
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it('calls the newest onClosed, and none for a spring cut short or a ring still open', async () => {
    const first = jest.fn();
    const latest = jest.fn();
    const tree = render(0.25, { onClosed: first });
    act(() => tree.update(ring(0.75, { onClosed: first })));
    expect(mockMotion.ends).toEqual([undefined]);
    act(() => tree.update(ring(1, { onClosed: first })));
    // A render during the spring does not start it again.
    act(() => tree.update(ring(1, { onClosed: latest })));
    expect(mockMotion.springs).toHaveLength(2);
    await end(false);
    expect(latest).not.toHaveBeenCalled();
    await end(true);
    expect(latest).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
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
