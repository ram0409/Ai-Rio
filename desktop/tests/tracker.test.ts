import { describe, expect, it } from 'vitest';
import { Tracker, type IdlePeriod, type Session } from '../src/tracker';

function setup() {
  const sessions: Session[] = [];
  const idle: IdlePeriod[] = [];
  const tracker = new Tracker((s) => sessions.push(s), (p) => idle.push(p));
  let now = new Date(2026, 2, 2, 9, 0, 0).getTime();
  /** Samples every 5 seconds; `idleAt` gives the idle time at each step. */
  const run = (seconds: number, idleAt: (elapsed: number) => number = () => 0, app = 'Code') => {
    for (let elapsed = 5; elapsed <= seconds; elapsed += 5) {
      now += 5000;
      tracker.tick({ now: new Date(now), idleSeconds: idleAt(elapsed), app });
    }
  };
  return { tracker, sessions, idle, run, sleep: (seconds: number) => (now += seconds * 1000) };
}

describe('Tracker', () => {
  it('counts active time per application', () => {
    const { tracker, run } = setup();
    run(605);
    expect(tracker.snapshot()).toMatchObject({ activeSeconds: 600, idleSeconds: 0, apps: [{ name: 'Code', seconds: 600 }] });
  });

  it('ends the session on a break and reports the idle period on return', () => {
    const { sessions, idle, run } = setup();
    run(605);
    run(600, (elapsed) => elapsed); // walks away for 10 minutes
    expect(sessions).toHaveLength(1);
    // Up to two minutes without input still counts as active; idle time after the person left is removed.
    expect(sessions[0]!.activeSeconds).toBeLessThanOrEqual(720);
    expect(sessions[0]!.idleSeconds).toBe(0);
    run(10);
    expect(idle).toHaveLength(1);
  });

  it('treats a gap in samples as sleep', () => {
    const { sessions, idle, run, sleep } = setup();
    run(125);
    sleep(3600);
    run(10);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.activeSeconds).toBe(120);
    expect(idle).toHaveLength(1);
  });
});
