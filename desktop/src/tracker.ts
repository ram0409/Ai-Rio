/** Turns periodic idle-time samples into work sessions. No Electron here, so it can be tested. */
import { randomUUID } from 'node:crypto';

export const IDLE_AFTER_SECONDS = 120;
export const BREAK_AFTER_SECONDS = 300;
const MAX_TICK_SECONDS = 15; // a longer gap means the machine slept

export interface Session {
  clientId: string;
  startedAt: string;
  endedAt: string;
  activeSeconds: number;
  idleSeconds: number;
  apps: { name: string; seconds: number }[];
}

export interface IdlePeriod {
  startedAt: string;
  endedAt: string;
}

export interface Sample {
  now: Date;
  /** Seconds since the last keyboard or mouse input (only the duration, never the input itself). */
  idleSeconds: number;
  app?: string;
}

const day = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

export class Tracker {
  private session: Session | null = null;
  private apps = new Map<string, number>();
  private lastTick: Date | null = null;
  private awaySince: Date | null = null;

  constructor(
    private onSessionEnd: (session: Session) => void,
    private onIdle: (period: IdlePeriod) => void,
  ) {}

  /** The running session as it stands, for periodic upload. */
  snapshot(): Session | null {
    if (!this.session) return null;
    return { ...this.session, apps: [...this.apps].map(([name, seconds]) => ({ name, seconds })) };
  }

  tick({ now, idleSeconds, app }: Sample) {
    const gap = this.lastTick ? (now.getTime() - this.lastTick.getTime()) / 1000 : 0;
    if (this.lastTick && gap > MAX_TICK_SECONDS) this.away(this.lastTick);
    this.lastTick = now;

    if (idleSeconds >= BREAK_AFTER_SECONDS) {
      this.away(new Date(now.getTime() - idleSeconds * 1000));
      return;
    }
    if (this.awaySince) {
      // Back at the computer.
      if ((now.getTime() - this.awaySince.getTime()) / 1000 >= BREAK_AFTER_SECONDS) {
        this.onIdle({ startedAt: this.awaySince.toISOString(), endedAt: now.toISOString() });
      }
      this.awaySince = null;
    }
    if (this.session && day(new Date(this.session.startedAt)) !== day(now)) this.close();
    if (!this.session) {
      if (idleSeconds >= IDLE_AFTER_SECONDS) return;
      this.session = { clientId: randomUUID(), startedAt: now.toISOString(), endedAt: now.toISOString(), activeSeconds: 0, idleSeconds: 0, apps: [] };
      return;
    }
    const elapsed = Math.round(Math.min(gap, MAX_TICK_SECONDS));
    this.session.endedAt = now.toISOString();
    if (idleSeconds >= IDLE_AFTER_SECONDS) this.session.idleSeconds += elapsed;
    else {
      this.session.activeSeconds += elapsed;
      if (app) this.apps.set(app, (this.apps.get(app) ?? 0) + elapsed);
    }
  }

  /** The user left at `since` (idle, lock screen or sleep). */
  away(since: Date) {
    if (!this.awaySince) this.awaySince = since;
    if (!this.session) return;
    // Time already counted as idle after `since` belongs to the break, not the session.
    const end = new Date(Math.max(since.getTime(), new Date(this.session.startedAt).getTime()));
    const overlap = Math.max(0, Math.round((new Date(this.session.endedAt).getTime() - end.getTime()) / 1000));
    this.session.idleSeconds = Math.max(0, this.session.idleSeconds - overlap);
    this.session.endedAt = end.toISOString();
    this.close();
  }

  close() {
    const done = this.snapshot();
    this.session = null;
    this.apps.clear();
    if (done && done.activeSeconds > 0) this.onSessionEnd(done);
  }

  stop() {
    this.close();
    this.lastTick = null;
    this.awaySince = null;
  }
}
