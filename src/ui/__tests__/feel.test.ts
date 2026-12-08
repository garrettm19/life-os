import { describe, expect, it, jest } from '@jest/globals';
import { feelCleared, feelMilestone, feelRecord } from '../feel';

const mockCalls: string[] = [];
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success' },
  impactAsync: async (style: string) => void mockCalls.push(style),
  notificationAsync: async (type: string) => void mockCalls.push(type),
}));

describe('haptics for a cleared day', () => {
  it('gives a milestone its own pattern: two heavy taps, then success', () => {
    jest.useFakeTimers();
    feelCleared();
    expect(mockCalls.splice(0)).toEqual(['success']);
    feelMilestone();
    jest.runAllTimers();
    expect(mockCalls.splice(0)).toEqual(['heavy', 'heavy', 'success']);
    jest.useRealTimers();
  });

  it('gives a lift record a pattern of its own: two medium taps, then a heavy one', () => {
    jest.useFakeTimers();
    feelRecord();
    jest.runAllTimers();
    expect(mockCalls.splice(0)).toEqual(['medium', 'medium', 'heavy']);
    jest.useRealTimers();
  });
});
