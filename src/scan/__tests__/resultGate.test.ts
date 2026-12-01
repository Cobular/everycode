import type { ScanResult } from '@/core/scan-result';

import { createResultGate } from '../resultGate';

const code = { format: 'QRCode', text: 'WIFI:S:Everycode Guest;T:WPA;P:hunter22;;' } as ScanResult;
const frame = { width: 1280, height: 720 };

describe('createResultGate', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('passes frames with codes through and reports [] once they are gone', () => {
    const emit = jest.fn();
    const gate = createResultGate(emit, 400);
    gate.push([code], frame);
    jest.advanceTimersByTime(200);
    gate.push([code], frame);
    expect(emit).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(399);
    expect(emit).toHaveBeenCalledTimes(2);
    jest.advanceTimersByTime(1);
    expect(emit).toHaveBeenLastCalledWith([], frame);
    jest.advanceTimersByTime(5000);
    expect(emit).toHaveBeenCalledTimes(3);
  });

  it('ignores empty frames (only the timer clears)', () => {
    const emit = jest.fn();
    const gate = createResultGate(emit, 400);
    gate.push([], frame);
    expect(emit).not.toHaveBeenCalled();
  });

  it('cancel drops the pending clear', () => {
    const emit = jest.fn();
    const gate = createResultGate(emit, 400);
    gate.push([code], frame);
    gate.cancel();
    jest.advanceTimersByTime(1000);
    expect(emit).toHaveBeenCalledTimes(1);
  });
});
