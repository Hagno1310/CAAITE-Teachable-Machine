import { describe, expect, it } from 'vitest';
import { IDLE, press, release, tick, type RecordSettings, type RecorderState } from './recorder';

/** Drives the recorder with a fake clock; returns capture times. */
function run(settings: RecordSettings, events: { at: number; do: 'press' | 'release' }[], until: number, step = 10) {
  let s: RecorderState = IDLE;
  const captures: number[] = [];
  for (let now = 0; now <= until; now += step) {
    for (const e of events.filter((e) => e.at === now)) s = e.do === 'press' ? press(s, settings, now) : release(s, settings);
    const r = tick(s, settings, now);
    s = r.state;
    if (r.capture) captures.push(now);
  }
  return { captures, state: s };
}

const hold: RecordSettings = { fps: 10, holdToRecord: true, delaySec: 2, durationSec: 1 };
const click: RecordSettings = { ...hold, holdToRecord: false };

describe('recorder (FR-SMP-001/002)', () => {
  it('hold-to-record captures at the set FPS while held and stops on release', () => {
    const { captures, state } = run(hold, [{ at: 0, do: 'press' }, { at: 1000, do: 'release' }], 2000);
    expect(captures).toEqual([0, 100, 200, 300, 400, 500, 600, 700, 800, 900]);
    expect(state).toEqual(IDLE);
  });

  it('click mode counts down the delay, then records for the duration by itself', () => {
    const { captures, state } = run(click, [{ at: 0, do: 'press' }, { at: 50, do: 'release' }], 4000);
    expect(captures).toEqual([2000, 2100, 2200, 2300, 2400, 2500, 2600, 2700, 2800, 2900]);
    expect(state).toEqual(IDLE);
  });

  it('reports the whole seconds left during the countdown', () => {
    let s = press(IDLE, click, 0);
    expect(tick(s, click, 0).countdown).toBe(2);
    s = tick(s, click, 1500).state;
    expect(tick(s, click, 1500).countdown).toBe(1);
  });

  it('pressing again in click mode cancels the countdown or recording', () => {
    const { captures, state } = run(click, [{ at: 0, do: 'press' }, { at: 2300, do: 'press' }], 4000);
    expect(captures).toEqual([2000, 2100, 2200]);
    expect(state).toEqual(IDLE);
  });

  it('a slow consumer gets fewer captures, never a burst to catch up', () => {
    const { captures } = run(hold, [{ at: 0, do: 'press' }, { at: 900, do: 'release' }], 900, 300);
    expect(captures).toEqual([0, 300, 600]);
  });
});

import { defaultRecordSettings } from './recorder';

describe('defaultRecordSettings (spike #1)', () => {
  it('records 10 FPS on Android and 24 FPS on desktop, hold-to-record by default', () => {
    expect(defaultRecordSettings(true)).toMatchObject({ fps: 10, holdToRecord: true });
    expect(defaultRecordSettings(false)).toMatchObject({ fps: 24, holdToRecord: true });
  });
});
