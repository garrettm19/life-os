import { describe, expect, it } from '@jest/globals';
import { isModifiedClick } from '../modified-click';

describe('isModifiedClick', () => {
  it('is false for a plain click and for a press on the phone', () => {
    expect(isModifiedClick({ button: 0 })).toBe(false);
    expect(
      isModifiedClick({ metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }),
    ).toBe(false);
    expect(isModifiedClick({})).toBe(false);
  });

  it('is true for Cmd, Ctrl, Shift, Alt and a middle click', () => {
    for (const event of [
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ])
      expect([event, isModifiedClick(event)]).toEqual([event, true]);
  });
});
