import { describe, expect, it } from 'vitest';
import { elapsed, series } from '@/views/runtime-monitor/monitor';

describe('runtime trend', () => {
  const history = [{ at: 1000, host: 1, lab: 0 }, { at: 2000, host: 1, lab: 2 }];
  it('uses only counts observed by the requested time', () => {
    expect(series(history, 0, 999)).toEqual([]);
    expect(series(history, 0, 1500)).toEqual([history[0], { at: 1500, host: 1, lab: 0 }]);
    expect(series(history, 1500, 2000)).toEqual([{ at: 1500, host: 1, lab: 0 }, history[1]]);
    expect(series(history, 2500, 3000)).toEqual([
      { at: 2500, host: 1, lab: 2 }, { at: 3000, host: 1, lab: 2 },
    ]);
  });
  it('does not show negative elapsed time between ticks', () => {
    expect(elapsed(1500, 1000)).toBe('0 秒');
    expect(elapsed(0, 61000)).toBe('1 分 1 秒');
    expect(elapsed(0, 3661000)).toBe('1 时 1 分');
  });
});
