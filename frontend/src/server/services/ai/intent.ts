/** Deterministic English/Tamil understanding for the common requests. No model needed. */
import { stripWakeWord } from '../../../lib/wake-word';
import { inZone } from '../../lib/time';
import type { ReminderType } from '../../models/index';
import type { Schedule } from '../reminders/schedule';

export interface When {
  everyMinutes?: number;
  inMinutes?: number;
  /** 24h "HH:mm". */
  time?: string;
  repeat?: 'daily' | 'weekdays';
  tomorrow?: boolean;
}

export type Intent =
  | { kind: 'greet' }
  | { kind: 'confirm' }
  | { kind: 'reject' }
  | { kind: 'log_water'; amountMl: number }
  | { kind: 'log_activity'; activity: 'stand' | 'stretch' | 'walk'; durationMinutes: number }
  | { kind: 'reminder'; type: ReminderType; title: string; when: When }
  | { kind: 'working_time' | 'health_summary' | 'water_status' | 'sleep_status' | 'eye_break' | 'upcoming' | 'urgent' | 'crisis' };

export { stripWakeWord };

const pad = (n: number) => String(n).padStart(2, '0');

export function parseWhen(text: string, now: Date, tz: string): When {
  const t = text.toLowerCase();
  const when: When = {};
  const minutes = (n: string, unit: string) => Number(n) * (/^h|மணி/.test(unit) ? 60 : 1);

  const every =
    t.match(/every\s+(\d+)\s*(minutes?|mins?|hours?|hrs?)/) ?? t.match(/ஒவ்வொரு\s+(\d+)\s*(நிமிட|மணி)/);
  if (every) when.everyMinutes = minutes(every[1]!, every[2]!);
  else if (/every half (an )?hour/.test(t)) when.everyMinutes = 30;
  else if (/every hour|hourly|ஒவ்வொரு மணி/.test(t)) when.everyMinutes = 60;

  const later =
    t.match(/\bin\s+(\d+)\s*(minutes?|mins?|hours?|hrs?)/) ??
    t.match(/(\d+)\s*(minutes?|mins?|hours?) (?:from now|later)/) ??
    t.match(/(\d+)\s*(நிமிட|மணி நேர)(?:த்தில்|ங்களில்|ம் கழித்து|த்திற்குப் பிறகு| கழித்து|த்தில)/);
  if (later) when.inMinutes = minutes(later[1]!, later[2]!);
  else if (/(\d+)\s*(?:nimisham|nimidam)/.test(t)) when.inMinutes = Number(t.match(/(\d+)\s*(?:nimisham|nimidam)/)![1]);
  else if (/\bin half an hour/.test(t)) when.inMinutes = 30;
  else if (/\bin an hour/.test(t)) when.inMinutes = 60;

  if (/every weekday|on weekdays/.test(t)) when.repeat = 'weekdays';
  else if (/every\s?day|daily|each day|தினமும்|தினசரி/.test(t)) when.repeat = 'daily';
  if (/tomorrow|நாளை/.test(t)) when.tomorrow = true;

  const tamil = t.match(/(\d{1,2})(?::(\d{2}))?\s*(?:மணிக்கு|mani\s?k+u\b)/);
  const clock = t.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/) ?? tamil;
  if (/\bat noon\b/.test(t)) when.time = '12:00';
  else if (clock) {
    let hour = Number(clock[1]);
    const minute = Number(clock[2] ?? 0);
    const meridiem = tamil
      ? (/காலை/.test(t) ? 'a' : /மதியம்|மாலை|இரவு/.test(t) ? 'p' : '')
      : (clock[3] ?? '')[0] ?? '';
    if (hour <= 23 && minute <= 59) {
      if (meridiem === 'p' && hour < 12) hour += 12;
      else if (meridiem === 'a' && hour === 12) hour = 0;
      else if (!meridiem && hour >= 1 && hour <= 12) {
        // "at 5": the next 5 o'clock that is still ahead, favouring waking hours.
        if (when.tomorrow || when.repeat) hour = hour < 7 ? hour + 12 : hour;
        else {
          const local = inZone(now, tz);
          const current = local.hour * 60 + local.minute;
          const am = (hour % 12) * 60 + minute;
          hour = am > current && hour >= 6 && hour < 12 ? hour : am + 720 > current ? (hour % 12) + 12 : hour;
        }
      }
      when.time = `${pad(hour)}:${pad(minute)}`;
    }
  }
  return when;
}

/** Turns a time description into a concrete schedule, or null if none was given. */
export function toSchedule(when: When, now: Date, tz: string): Schedule | null {
  if (when.everyMinutes) {
    return { kind: 'interval', intervalMinutes: Math.min(1440, Math.max(5, when.everyMinutes)) };
  }
  const local = inZone(now, tz);
  if (when.inMinutes) {
    const at = local.plus({ minutes: when.inMinutes }).plus({ seconds: 59 }).startOf('minute');
    return { kind: 'once', date: at.toISODate()!, time: at.toFormat('HH:mm') };
  }
  if (!when.time) return null;
  if (when.repeat === 'daily') return { kind: 'daily', time: when.time };
  if (when.repeat === 'weekdays') return { kind: 'weekly', time: when.time, days: [1, 2, 3, 4, 5] };
  const passed = when.time <= local.toFormat('HH:mm');
  const date = local.plus({ days: when.tomorrow || passed ? 1 : 0 }).toISODate()!;
  return { kind: 'once', date, time: when.time };
}

const TYPE_PATTERNS: [ReminderType, RegExp, string][] = [
  ['water', /water|hydrat|drink|thanni|thanneer|தண்ணீர்|நீர்/i, 'Drink water'],
  ['eye', /\beyes?\b|blink|20.20|கண்/i, 'Eye break'],
  ['stretch', /stretch|நீட்ட/i, 'Stretch'],
  ['stand', /stand\s?up|\bstand\b|எழுந்/i, 'Stand up'],
  ['walk', /\bwalk|நட(?:ை|க்க|ங்)/i, 'Take a walk'],
  ['food', /saapt|saappa|breakfast|lunch|dinner|snack|\beat\b|meal|சாப்பி|உணவு/i, 'Meal'],
  ['sleep', /thoong|thookam|sleep|\bbed\b|தூங்|தூக்க/i, 'Go to sleep'],
];

function reminderSubject(text: string) {
  return text
    .replace(/^.*?\bremind(?:er)?(?: me)?(?: to| about| for| that)?\s*/i, '')
    .replace(/\b(?:every|in)\s+(?:\d+\s*)?(?:half an? )?(?:minutes?|mins?|hours?|hrs?|day|weekday|an hour)\b.*$/i, '')
    .replace(/\b(?:at\s+(?:\d.*|noon)|tomorrow|daily|everyday|hourly|from now|on weekdays)\b/gi, '')
    .replace(/(?:எனக்கு|நினைவூட்டு\S*|ஞாபகப்படுத்த\S*)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.]+|[\s,.?!]+$/g, '');
}

export function parseIntent(input: string, now: Date, tz: string): Intent | null {
  const text = stripWakeWord(input);
  const t = text.toLowerCase();

  // Just the name, or a bare hello.
  if (/^(?:(?:hi|hello|hey|வணக்கம்)[\s,.!?]*)?$/.test(t)) return { kind: 'greet' };

  if (/suicid|kill myself|end my life|self[- ]?harm|hurt myself|தற்கொலை/.test(t)) return { kind: 'crisis' };
  if (/chest pain|can(?:'|no)?t breathe|difficulty breathing|fainted|unconscious|having a stroke|heart attack|நெஞ்சு வலி|மூச்சு விட முடிய/.test(t)) {
    return { kind: 'urgent' };
  }

  if (/^(?:yes|yeah|yep|sure|ok|okay|confirm|please do|do it|go ahead|ஆம்|சரி|ஆமாம்|aama|aamam|seri|save pannu|pannunga|pannu)(?:[\s,]+(?:please|confirm|do it))?[\s.!]*$/.test(t)) {
    return { kind: 'confirm' };
  }
  if (/^(?:no|nope|cancel|don'?t|never ?mind|வேண்டாம்|இல்லை|ரத்து|venam|vendam|vendaam|illa)(?:[\s,]+(?:thanks|thank you|cancel))?[\s.!]*$/.test(t)) {
    return { kind: 'reject' };
  }

  if (/\b(?:upcoming|my|next) reminders?\b|what .*remind|என் நினைவூட்டல்/.test(t)) return { kind: 'upcoming' };

  if (/nyabaga|gnabaga|\bremind\b|\b(?:set|create|add)\b.*\breminder\b|நினைவூட்|ஞாபகப்படுத்/.test(t)) {
    const match = TYPE_PATTERNS.find(([, pattern]) => pattern.test(t));
    const subject = reminderSubject(text);
    const capital = subject.charAt(0).toUpperCase() + subject.slice(1);
    const type = match?.[0] ?? 'custom';
    const title = (type === 'custom' || type === 'food' ? capital : match![2]) || match?.[2] || 'Reminder';
    return { kind: 'reminder', type, title: title.slice(0, 100), when: parseWhen(text, now, tz) };
  }

  // "How much water have I had?" asks about the log; it must not add to it.
  const asking = /^(?:how|what|did|have|has|do|am|is|was|when|why)\b|how (?:much|many)|எவ்வளவு|எத்தனை|\b(?:evlo|evalo|evvalavu|ethana)\b/.test(t);
  if (!asking && /\b(?:drank|had|add|log|record)\b|குடித்தேன்|குடிச்சேன்|\bkudi(?:chen|chiten|ten)\b|\bkuduchen\b/.test(t) && /water|\bml\b|glass|cup|bottle|lit(?:re|er)|தண்ணீர்|மி\.?லி|டம்ளர்|thanni|thanneer|tumbler/.test(t)) {
    const amount = t.match(/(\d+(?:\.\d+)?)\s*(ml|millilit\w*|மி\.?லி\w*|l\b|lit(?:re|er)s?|லிட்டர்)/);
    const unitSize = /bottle|பாட்டில்/.test(t) ? 500 : /cup/.test(t) ? 200 : 250;
    const count = Number(t.match(/(\d+)\s*(?:glass|cup|bottle|டம்ளர்)/)?.[1] ?? 1);
    const amountMl = amount
      ? Math.round(Number(amount[1]) * (/^(?:l|lit|லிட்)/.test(amount[2]!) ? 1000 : 1))
      : count * unitSize;
    if (amountMl > 0 && amountMl <= 3000) return { kind: 'log_water', amountMl };
  }

  const activity = !asking && t.match(/\bi (?:just )?(walked|stretched|stood up|did (?:some )?stretch\w*)\b/);
  if (activity) {
    const word = activity[1]!;
    return {
      kind: 'log_activity',
      activity: word.startsWith('walk') ? 'walk' : word.startsWith('stood') ? 'stand' : 'stretch',
      durationMinutes: Math.min(600, Number(t.match(/(\d+)\s*min/)?.[1] ?? 5)),
    };
  }

  if (/how long.*(?:work|sitting|computer|screen)|screen ?time|எவ்வளவு நேரம்.*(?:வேலை|அமர்|கணினி)|(?:வேலை|கணினி).*எவ்வளவு நேரம்/.test(t)) {
    return { kind: 'working_time' };
  }
  if (/(?:health|wellness|daily|today'?s?).*(?:summary|report)|summar\w*.*(?:today|day|health)|how (?:am i|have i been) doing|உடல்நல.*(?:சுருக்கம்|அறிக்கை)|இன்றைய.*(?:சுருக்கம்|அறிக்கை)/.test(t)) {
    return { kind: 'health_summary' };
  }
  if (/(?:evlo|evalo|evvalavu).*(?:thanni|thanneer|water)|(?:thanni|thanneer).*(?:evlo|evalo|evvalavu)/.test(t)) return { kind: 'water_status' };
  if (/how much (?:water|did i drink|have i drunk)|water (?:intake|status|today|progress)|did i drink|have i (?:had|drunk).*water|தண்ணீர்.*எவ்வளவு|எவ்வளவு.*தண்ணீர்/.test(t)) return { kind: 'water_status' };
  if (/how (?:did|long did|much did) i sleep|my sleep\b|தூக்கம் எப்படி|எவ்வளவு.*தூங்/.test(t)) return { kind: 'sleep_status' };
  if (/(?:start|take|do).*(?:eye break|20.20.20)|eyes? (?:are |feel )?(?:tired|strained)|eye strain|கண் ஓய்வு/.test(t)) return { kind: 'eye_break' };
  return null;
}
