import { spokenText } from '../src/server/modules/ai';
import { detectStyle } from '../src/server/services/ai/language';
import { hasWakeWord, stripWakeWord } from '../src/lib/wake-word';
import { describe, expect, it } from 'vitest';
import { usesOnlyKnownNumbers } from '../src/server/services/ai/assistant';
import { parseIntent, parseWhen, toSchedule } from '../src/server/services/ai/intent';
import { isQuiet, nextOccurrence, quietEnd } from '../src/server/services/reminders/schedule';

const TZ = 'Asia/Kolkata';
/** IST wall-clock time on Monday 2 March 2026. */
const ist = (time: string, date = '2026-03-02') => new Date(`${date}T${time}:00+05:30`);

describe('tanglish', () => {
  it('is told apart from English and Tamil, and understood', () => {
    expect(detectStyle('how much water did I drink')).toBe('en');
    expect(detectStyle('naan thanni kudichen')).toBe('tanglish');
    expect(detectStyle('தண்ணீர் எவ்வளவு')).toBe('ta');
    const now = new Date();
    expect(parseIntent('Rio, naan 250 ml thanni kudichen', now, 'UTC')).toEqual({ kind: 'log_water', amountMl: 250 });
    expect(parseIntent('evlo thanni kudichen', now, 'UTC')).toEqual({ kind: 'water_status' });
    expect(parseIntent('seri', now, 'UTC')).toEqual({ kind: 'confirm' });
    expect(parseIntent('enaku 30 nimisham la thanni kudikka nyabagam paduthu', now, 'UTC')).toMatchObject({ kind: 'reminder', type: 'water', when: { inMinutes: 30 } });
  });
});

describe('wake word', () => {
  it('answers to Rio only when the name opens the sentence', () => {
    for (const call of ['Rio', 'hey Rio,', 'Ryo how much water did I drink', 'ரியோ']) expect(hasWakeWord(call)).toBe(true);
    for (const other of ['book a trip to Rio', 'riot police', 'ரியோவில் வானிலை']) expect(hasWakeWord(other)).toBe(false);
    for (const call of ['Leo', 'hey real how are you']) expect(hasWakeWord(call)).toBe(true);
    expect(hasWakeWord('video of my walk')).toBe(false);
    expect(spokenText({ segments: [{ text: 'Subscribe to the channel!' }] })).toBe('');
    expect(spokenText({ text: 'Subtitles by the Amara.org community' })).toBe('');
    expect(spokenText({ segments: [{ text: 'hello', no_speech_prob: 0.9 }] })).toBe('');
    expect(stripWakeWord('Hey Rio, start an eye break')).toBe('start an eye break');
    expect(parseIntent('Rio', new Date(), 'UTC')).toEqual({ kind: 'greet' });
  });
});

describe('nextOccurrence', () => {
  const water = { kind: 'interval' as const, intervalMinutes: 60, windowStart: '09:00', windowEnd: '18:00', days: [1, 2, 3, 4, 5] };

  it('repeats inside the window', () => {
    expect(nextOccurrence(water, ist('10:15'), TZ)).toEqual(ist('11:15'));
  });
  it('waits for the window to open', () => {
    expect(nextOccurrence(water, ist('06:00'), TZ)).toEqual(ist('10:00'));
  });
  it('rolls to the next allowed day, skipping the weekend', () => {
    expect(nextOccurrence(water, ist('17:30', '2026-03-06'), TZ)).toEqual(ist('10:00', '2026-03-09'));
  });
  it('handles windows that cross midnight', () => {
    const night = { ...water, windowStart: '22:00', windowEnd: '06:00' };
    expect(nextOccurrence(night, ist('23:30'), TZ)).toEqual(ist('00:30', '2026-03-03'));
  });
  it('schedules daily, weekly and one-off times', () => {
    expect(nextOccurrence({ kind: 'daily', time: '13:00' }, ist('14:00'), TZ)).toEqual(ist('13:00', '2026-03-03'));
    expect(nextOccurrence({ kind: 'weekly', time: '13:00', days: [3] }, ist('14:00'), TZ)).toEqual(ist('13:00', '2026-03-04'));
    expect(nextOccurrence({ kind: 'once', date: '2026-03-02', time: '13:00' }, ist('14:00'), TZ)).toBeNull();
  });
});

describe('quiet hours', () => {
  const quiet = { enabled: true, start: '22:30', end: '07:00' };
  it('covers the overnight range', () => {
    expect(isQuiet(ist('23:00'), quiet, TZ)).toBe(true);
    expect(isQuiet(ist('06:59'), quiet, TZ)).toBe(true);
    expect(isQuiet(ist('07:00'), quiet, TZ)).toBe(false);
    expect(quietEnd(ist('23:00'), quiet, TZ)).toEqual(ist('07:00', '2026-03-03'));
  });
});

describe('intent parsing', () => {
  const now = ist('10:00');

  it('recognises reminder requests in English and Tamil', () => {
    expect(parseIntent('HealthMate, remind me to drink water', now, TZ)).toMatchObject({ kind: 'reminder', type: 'water' });
    expect(parseIntent('remind me to call the client at 5 pm', now, TZ)).toMatchObject({
      kind: 'reminder', type: 'custom', title: 'Call the client', when: { time: '17:00' },
    });
    expect(parseIntent('30 நிமிடத்தில் தண்ணீர் குடிக்க நினைவூட்டு', now, TZ)).toMatchObject({
      kind: 'reminder', type: 'water', when: { inMinutes: 30 },
    });
  });

  it('reads times', () => {
    expect(parseWhen('every 45 minutes', now, TZ)).toEqual({ everyMinutes: 45 });
    expect(parseWhen('at 5', now, TZ).time).toBe('17:00');
    expect(parseWhen('at 11', now, TZ).time).toBe('11:00');
    expect(parseWhen('tomorrow at 9 am', now, TZ)).toMatchObject({ time: '09:00', tomorrow: true });
    expect(toSchedule({ inMinutes: 30 }, now, TZ)).toEqual({ kind: 'once', date: '2026-03-02', time: '10:30' });
    expect(toSchedule({ time: '09:00' }, now, TZ)).toEqual({ kind: 'once', date: '2026-03-03', time: '09:00' });
    expect(toSchedule({}, now, TZ)).toBeNull();
  });

  it('never treats a question about water as a request to log it', () => {
    for (const question of [
      'how much water have I had?', 'How much water did I drink today', 'did I drink water', 'have I had enough water?',
      'எவ்வளவு தண்ணீர் குடித்தேன்?',
    ]) {
      expect(parseIntent(question, now, TZ), question).toEqual({ kind: 'water_status' });
    }
  });

  it('recognises logging and questions', () => {
    expect(parseIntent('I drank 300 ml of water', now, TZ)).toEqual({ kind: 'log_water', amountMl: 300 });
    expect(parseIntent('add 2 glasses of water', now, TZ)).toEqual({ kind: 'log_water', amountMl: 500 });
    expect(parseIntent('How long have I been working?', now, TZ)).toEqual({ kind: 'working_time' });
    expect(parseIntent("Give me today's health summary", now, TZ)).toEqual({ kind: 'health_summary' });
    expect(parseIntent('yes please', now, TZ)).toEqual({ kind: 'confirm' });
    expect(parseIntent('I have chest pain', now, TZ)).toEqual({ kind: 'urgent' });
    expect(parseIntent('why is the sky blue', now, TZ)).toBeNull();
  });
});

describe('AI summary number check', () => {
  const facts = 'Water: 1,500 ml\nSleep: 7 hours 10 minutes';
  it('accepts copied numbers and rejects invented ones', () => {
    expect(usesOnlyKnownNumbers('You drank 1500 ml and slept 7 hours.', facts)).toBe(true);
    expect(usesOnlyKnownNumbers('You walked 8000 steps.', facts)).toBe(false);
  });
});
