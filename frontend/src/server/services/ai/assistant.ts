/**
 * The assistant. Common requests are answered from real data by rules; everything else goes to the model.
 * Nothing is written to the database until the user confirms a proposed action, and every action is
 * validated here first. The model never touches the database.
 */
import { DateTime } from 'luxon';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError, notFound } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { formatDuration, inZone, localDate } from '../../lib/time';
import {
  ActivityLog, Conversation, ConversationMessage, REMINDER_TYPES, Reminder, type Preferences,
} from '../../models/index';
import { createReminder, reminderBody } from '../../modules/reminders';
import { logWater } from '../../modules/water';
import type { Report } from '../insights';
import { nextOccurrence, type Schedule } from '../reminders/schedule';
import { writeBackToPreferences } from '../reminders/system';
import { currentStretch, getPreferences, todayMetrics, type DayMetrics } from '../stats';
import { parseIntent, stripWakeWord, toSchedule, type Intent, type When } from './intent';
import { ASSISTANT_NAME } from '../../../lib/wake-word';
import { detectStyle } from './language';
import { getProvider, type ChatMessage } from './provider';

/** `tl` is Tanglish: Tamil typed in English letters. */
type Lang = 'en' | 'ta' | 'tl';
type ActionType = 'create_reminder' | 'enable_reminder' | 'log_water' | 'log_activity';

interface Action {
  type: ActionType;
  params: Record<string, unknown>;
  summary: string;
}

interface Reply {
  content: string;
  provider: 'rules' | 'model' | 'safety' | 'fallback';
  action?: Action;
  /** Something for the screen to do that changes no data. */
  clientAction?: 'start_eye_break';
}

const say = (lang: Lang, en: string, ta: string, tl = en) => (lang === 'ta' ? ta : lang === 'tl' ? tl : en);
/** Durations and dates are only worded in English and Tamil. */
const base = (lang: Lang) => (lang === 'ta' ? 'ta' : 'en');
const clock = (date: Date, tz: string) => inZone(date, tz).toFormat('h:mm a');

function describeSchedule(s: Schedule, tz: string, lang: Lang): string {
  if (s.kind === 'interval') return say(lang, `every ${s.intervalMinutes} minutes`, `ஒவ்வொரு ${s.intervalMinutes} நிமிடத்திற்கும்`);
  const at = DateTime.fromFormat(s.time!, 'HH:mm').toFormat('h:mm a');
  if (s.kind === 'daily') return say(lang, `every day at ${at}`, `தினமும் ${at} மணிக்கு`);
  if (s.kind === 'weekly') return say(lang, `on weekdays at ${at}`, `வார நாட்களில் ${at} மணிக்கு`);
  const today = localDate(new Date(), tz);
  const day = s.date === today ? say(lang, 'today', 'இன்று') : say(lang, 'tomorrow', 'நாளை');
  return say(lang, `${day} at ${at}`, `${day} ${at} மணிக்கு`);
}

async function proposeReminder(
  userId: string, prefs: Preferences, lang: Lang,
  type: (typeof REMINDER_TYPES)[number], title: string, when: When,
): Promise<Reply> {
  const tz = prefs.timezone;
  const schedule = toSchedule(when, new Date(), tz);
  const repeating = ['water', 'eye', 'stand', 'stretch', 'walk'].includes(type);

  if (!schedule) {
    if (!repeating) {
      return {
        provider: 'rules',
        content: say(lang,
          `Sure. When should I remind you? For example "remind me to ${title.toLowerCase()} at 5 pm" or "in 30 minutes".`,
          `சரி. எப்போது நினைவூட்ட வேண்டும்? உதாரணம்: "மாலை 5 மணிக்கு நினைவூட்டு".`,
          'Seri. Eppo remind pannanum? Example: "5 manikku remind pannu".'),
      };
    }
    // Water, eye and movement reminders already exist as built-ins, so switch those on instead of duplicating.
    const builtIn = await Reminder.findOne({ userId, systemKey: type });
    if (builtIn) {
      const every = describeSchedule(builtIn.schedule as Schedule, tz, lang);
      if (builtIn.enabled) {
        const next = builtIn.nextTriggerAt ? clock(builtIn.nextTriggerAt, tz) : null;
        return {
          provider: 'rules',
          content: say(lang,
            `Sure! Your "${builtIn.title}" reminder is already on, ${every}.${next ? ` The next one is at ${next}.` : ''}`,
            `சரி! "${builtIn.title}" நினைவூட்டல் ஏற்கனவே இயக்கத்தில் உள்ளது, ${every}.${next ? ` அடுத்தது ${next}.` : ''}`),
        };
      }
      return {
        provider: 'rules',
        content: say(lang, `Sure! Shall I turn on "${builtIn.title}", ${every}?`, `சரி! "${builtIn.title}" நினைவூட்டலை ${every} இயக்கட்டுமா?`),
        action: { type: 'enable_reminder', params: { systemKey: type }, summary: `${builtIn.title}, ${every}` },
      };
    }
  }

  const final = schedule!;
  const description = describeSchedule(final, tz, lang);
  return {
    provider: 'rules',
    content: say(lang,
      `Sure! I can remind you: "${title}" ${description}. Shall I save it?`,
      `சரி! "${title}" என ${description} நினைவூட்டுகிறேன். சேமிக்கட்டுமா?`),
    action: {
      type: 'create_reminder',
      params: { type, title, message: '', schedule: final, enabled: true, voice: true },
      summary: `${title}, ${description}`,
    },
  };
}

function waterLine(day: DayMetrics, lang: Lang) {
  return say(lang,
    `Your water intake is ${day.waterMl} ml out of ${day.waterTargetMl} ml.`,
    `நீங்கள் ${day.waterTargetMl} மிலி இலக்கில் ${day.waterMl} மிலி தண்ணீர் குடித்துள்ளீர்கள்.`,
    `Innaiku neenga ${day.waterMl} ml thanni kudichirukeenga. Target ${day.waterTargetMl} ml.`);
}

async function answer(userId: string, prefs: Preferences, lang: Lang, intent: Intent): Promise<Reply | null> {
  const rules = (content: string, extra: Partial<Reply> = {}): Reply => ({ provider: 'rules', content, ...extra });
  const tz = prefs.timezone;

  switch (intent.kind) {
    case 'crisis':
      return {
        provider: 'safety',
        content: say(lang,
          "I'm really sorry you're feeling this way. You deserve support from a person right now. Please call your local emergency number (112 in India and the EU), or Tele-MANAS on 14416 in India, or reach out to someone you trust.",
          'நீங்கள் இப்படி உணர்வது வருத்தமளிக்கிறது. உடனே ஒருவரின் உதவியைப் பெறுங்கள்: 112 அல்லது Tele-MANAS 14416 ஐ அழையுங்கள், அல்லது நம்பிக்கையானவரிடம் பேசுங்கள்.'),
      };
    case 'urgent':
      return {
        provider: 'safety',
        content: say(lang,
          "That can be serious and I can't assess it. Please contact emergency services (112 in India and the EU) or a doctor right away.",
          'இது தீவிரமாக இருக்கலாம்; என்னால் மதிப்பிட முடியாது. உடனே 112 அல்லது மருத்துவரைத் தொடர்பு கொள்ளுங்கள்.'),
      };
    case 'reminder':
      return proposeReminder(userId, prefs, lang, intent.type, intent.title, intent.when);
    case 'log_water':
      return rules(say(lang, `Shall I log ${intent.amountMl} ml of water?`, `${intent.amountMl} மிலி தண்ணீரைப் பதிவு செய்யட்டுமா?`, `${intent.amountMl} ml thanni log pannattuma?`), {
        action: { type: 'log_water', params: { amountMl: intent.amountMl }, summary: `${intent.amountMl} ml water` },
      });
    case 'log_activity':
      return rules(say(lang,
        `Shall I record ${intent.durationMinutes} minutes of ${intent.activity}?`,
        `${intent.durationMinutes} நிமிட செயல்பாட்டைப் பதிவு செய்யட்டுமா?`,
        `${intent.durationMinutes} nimisham ${intent.activity} record pannattuma?`), {
        action: {
          type: 'log_activity',
          params: { type: intent.activity, durationMinutes: intent.durationMinutes },
          summary: `${intent.activity}, ${intent.durationMinutes} min`,
        },
      });
    case 'greet':
      return rules(say(lang, `Yes, I'm ${ASSISTANT_NAME}. How can I help?`, 'சொல்லுங்கள், நான் ரியோ. எப்படி உதவலாம்?', `Sollunga, naan ${ASSISTANT_NAME}. Enna help venum?`));
    case 'eye_break':
      return rules(say(lang,
        'Let’s rest your eyes. Look at something 20 feet away for 20 seconds. If strain keeps coming back, an eye check is worthwhile.',
        'கண்களுக்கு ஓய்வு கொடுப்போம். 20 அடி தூரத்தில் உள்ள ஒன்றை 20 வினாடிகள் பாருங்கள்.',
        'Kannukku rest kudunga. 20 adi thooraththula irukkara oru porula 20 seconds paarunga.'), { clientAction: 'start_eye_break' });
    case 'water_status':
      return rules(waterLine(await todayMetrics(userId, prefs), lang));
    case 'working_time': {
      const [day, stretch] = await Promise.all([todayMetrics(userId, prefs), currentStretch(userId)]);
      if (!day.screenSeconds && stretch === null) {
        return rules(say(lang,
          "I'm not tracking any work time yet. Start the work timer on the Screen Time page, or connect the desktop app.",
          'இன்னும் வேலை நேரத்தைக் கண்காணிக்கவில்லை. Screen Time பக்கத்தில் டைமரைத் தொடங்குங்கள் அல்லது desktop app ஐ இணைக்கவும்.',
          'Innum work time track pannala. Screen Time page la timer start pannunga.'));
      }
      const total = formatDuration(day.screenSeconds, base(lang));
      const since = stretch === null ? '' : say(lang,
        ` It has been ${formatDuration(stretch)} since your last break.`,
        ` கடைசி இடைவேளைக்குப் பிறகு ${formatDuration(stretch, 'ta')} ஆகிறது.`,
        ` Last break eduthu ${formatDuration(stretch)} aachu.`);
      const advice = (stretch ?? 0) >= 45 * 60 ? say(lang, ' Take a short break.', ' சிறிது ஓய்வெடுங்கள்.', ' Konjam break edunga.') : '';
      return rules(say(lang, `You have been working for ${total} today.`, `இன்று ${total} வேலை செய்துள்ளீர்கள்.`, `Innaiku neenga ${total} velai senjirukeenga.`) + since + advice);
    }
    case 'health_summary': {
      const day = await todayMetrics(userId, prefs);
      const parts = [
        say(lang, `You have completed ${day.habitsCompleted} healthy habit${day.habitsCompleted === 1 ? '' : 's'} today.`, `இன்று ${day.habitsCompleted} ஆரோக்கியப் பழக்கங்களை முடித்துள்ளீர்கள்.`, `Innaiku ${day.habitsCompleted} healthy habits mudichirukeenga.`),
        waterLine(day, lang),
      ];
      if (day.screenSeconds) {
        parts.push(say(lang,
          `Screen time is ${formatDuration(day.screenSeconds)} with ${day.breaks} movement breaks.`,
          `திரை நேரம் ${formatDuration(day.screenSeconds, 'ta')}, ${day.breaks} இடைவேளைகள்.`,
          `Screen time ${formatDuration(day.screenSeconds)}, ${day.breaks} breaks.`));
      }
      if (day.sleepMinutes !== null) {
        parts.push(say(lang, `You slept ${formatDuration(day.sleepMinutes * 60)}.`, `${formatDuration(day.sleepMinutes * 60, 'ta')} தூங்கினீர்கள்.`,
          `${formatDuration(day.sleepMinutes * 60)} thoonguneenga.`));
      }
      if (day.score !== null) parts.push(say(lang, `Wellness score: ${day.score} out of 100.`, `ஆரோக்கிய மதிப்பெண்: ${day.score}/100.`, `Wellness score 100 ku ${day.score}.`));
      return rules(parts.join(' '));
    }
    case 'sleep_status': {
      const day = await todayMetrics(userId, prefs);
      return rules(day.sleepMinutes === null
        ? say(lang, "You haven't logged last night's sleep yet. You can add it on the Sleep page.", 'நேற்றிரவு தூக்கம் இன்னும் பதிவு செய்யப்படவில்லை.', 'Nethu night thookam innum log pannala. Sleep page la add pannunga.')
        : say(lang,
          `You slept ${formatDuration(day.sleepMinutes * 60)} against a target of ${prefs.sleepTargetHours} hours.`,
          `${prefs.sleepTargetHours} மணி இலக்கில் ${formatDuration(day.sleepMinutes * 60, 'ta')} தூங்கினீர்கள்.`,
          `Neenga ${formatDuration(day.sleepMinutes * 60)} thoonguneenga. Target ${prefs.sleepTargetHours} hours.`));
    }
    case 'upcoming': {
      const next = await Reminder.find({ userId, enabled: true, nextTriggerAt: { $ne: null } }).sort({ nextTriggerAt: 1 }).limit(3);
      if (!next.length) return rules(say(lang, 'You have no upcoming reminders.', 'வரவிருக்கும் நினைவூட்டல்கள் இல்லை.', 'Ippo upcoming reminders edhuvum illa.'));
      const list = next.map((r) => `${r.title} (${clock(r.nextTriggerAt!, tz)})`).join(', ');
      return rules(say(lang, `Coming up: ${list}.`, `அடுத்து: ${list}.`, `Aduthu: ${list}.`));
    }
    default:
      return null;
  }
}

/* ---------- model ---------- */

const replySchema = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    action: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['none', 'create_reminder', 'log_water', 'log_activity'] },
        title: { type: 'string' },
        reminderType: { type: 'string', enum: [...REMINDER_TYPES] },
        time: { type: 'string', description: '24 hour HH:mm' },
        inMinutes: { type: 'integer' },
        everyMinutes: { type: 'integer' },
        daily: { type: 'boolean' },
        amountMl: { type: 'integer' },
        activity: { type: 'string', enum: ['stand', 'stretch', 'walk'] },
        durationMinutes: { type: 'integer' },
      },
      required: ['type'],
    },
  },
  required: ['reply', 'action'],
};

const modelReply = z.object({
  reply: z.string().min(1).max(3000),
  action: z.record(z.string(), z.unknown()).nullish(),
});
const modelAction = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('create_reminder'),
    title: z.string().trim().min(1).max(100),
    reminderType: z.enum(REMINDER_TYPES).catch('custom'),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().catch(undefined),
    inMinutes: z.number().int().min(1).max(10080).optional().catch(undefined),
    everyMinutes: z.number().int().min(5).max(1440).optional().catch(undefined),
    daily: z.boolean().optional(),
  }),
  z.object({ type: z.literal('log_water'), amountMl: z.number().int().min(1).max(3000) }),
  z.object({ type: z.literal('log_activity'), activity: z.enum(['stand', 'stretch', 'walk']), durationMinutes: z.number().int().min(1).max(600) }),
]);

/** Only accept a proposed action when the user's own words ask for one; small models over-propose. */
const ASKS_FOR_ACTION = /remind|reminder|alert|notify|log|add|record|track|drank|save|set |நினைவூட்|ஞாபக|பதிவு|சேர்/i;

async function facts(userId: string, prefs: Preferences) {
  const [day, stretch, upcoming] = await Promise.all([
    todayMetrics(userId, prefs),
    currentStretch(userId),
    Reminder.find({ userId, enabled: true, nextTriggerAt: { $ne: null } }).sort({ nextTriggerAt: 1 }).limit(3),
  ]);
  return [
    `Water today: ${day.waterMl} of ${day.waterTargetMl} ml`,
    `Screen time today: ${day.screenSeconds ? formatDuration(day.screenSeconds) : 'not tracked'}`,
    `Time since last break: ${stretch === null ? 'unknown' : formatDuration(stretch)}`,
    `Movement breaks today: ${day.breaks}`,
    `Eye breaks completed today: ${day.eyeCompleted}`,
    `Sleep last night: ${day.sleepMinutes === null ? 'not recorded' : formatDuration(day.sleepMinutes * 60)}`,
    `Meals logged today: ${day.meals}`,
    `Upcoming reminders: ${upcoming.map((r) => `${r.title} at ${clock(r.nextTriggerAt!, prefs.timezone)}`).join('; ') || 'none'}`,
  ].join('\n');
}

const TANGLISH_STYLE = 'Tanglish: casual spoken Tamil written in English letters, mixed with everyday English words. Never use Tamil script. Example: "Konjam break edunga, kannukku rest kudunga."';

/** Re-words the model's English answer for someone speaking Tanglish. Keeps the English if it cannot. */
async function toTanglish(english: string, prefs: Preferences): Promise<string> {
  try {
    const text = await getProvider().chat([
      { role: 'system', content: `Rewrite the message in ${TANGLISH_STYLE}. Keep every number, time and name exactly. Output only the rewritten message.` },
      { role: 'user', content: english },
    ], { model: prefs.ai!.model || undefined });
    const faithful = text && !/[\u0B80-\u0BFF{]/.test(text) && usesOnlyKnownNumbers(text, english);
    return faithful ? text.slice(0, 1500) : english;
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    return english;
  }
}

async function askModel(userId: string, prefs: Preferences, lang: Lang, text: string, history: ChatMessage[]): Promise<Reply> {
  const language = lang === 'tl' ? TANGLISH_STYLE : lang === 'ta' ? 'Tamil (தமிழ்)' : 'English';
  const system = [
    `You are ${ASSISTANT_NAME}, the friendly voice assistant of HealthMate AI, a wellness and productivity app for people who work at computers.`,
    `Reply in ${language}, in at most three short sentences suitable for reading aloud. No markdown.`,
    'You are not a doctor. Never diagnose, never suggest a disease or medicine; advise seeing a professional for health concerns.',
    'Only state measurements that appear in FACTS. If something is not there, say it has not been recorded.',
    'You cannot change anything yourself. Only when the user asks for a reminder or to record water or activity,',
    'fill "action" and ask them to confirm. Otherwise set action.type to "none".',
    `Current local time: ${inZone(new Date(), prefs.timezone).toFormat('cccc HH:mm')}.`,
    prefs.ai!.useHealthContext ? `FACTS\n${await facts(userId, prefs)}` : 'FACTS\nThe user has not shared their health data with you.',
  ].join('\n');

  let raw: string;
  try {
    raw = await getProvider().chat([{ role: 'system', content: system }, ...history, { role: 'user', content: text }], {
      model: prefs.ai!.model || undefined,
      schema: replySchema,
    });
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    logger.warn({ err: err.message }, 'AI model unavailable');
    return {
      provider: 'fallback',
      content: say(lang,
        `${err.message}. I can still help with reminders, water logging, your working time and today's health summary.`,
        'AI மாதிரி தற்போது கிடைக்கவில்லை. நினைவூட்டல்கள், தண்ணீர் பதிவு, வேலை நேரம் மற்றும் இன்றைய சுருக்கத்தில் உதவ முடியும்.'),
    };
  }

  let parsed: z.infer<typeof modelReply>;
  try {
    parsed = modelReply.parse(JSON.parse(raw));
  } catch {
    // Model ignored the schema: use its text and propose nothing.
    const content = raw.trim().startsWith('{') || !raw.trim()
      ? say(lang, "Sorry, I couldn't put that into words. Could you rephrase?", 'மன்னிக்கவும், மீண்டும் சொல்ல முடியுமா?')
      : raw.slice(0, 3000);
    return { provider: 'model', content };
  }

  const reply: Reply = { provider: 'model', content: parsed.reply };
  const proposed = modelAction.safeParse(parsed.action);
  if (!proposed.success || !ASKS_FOR_ACTION.test(text)) return reply;
  const action = proposed.data;

  if (action.type === 'log_water') {
    reply.action = { type: 'log_water', params: { amountMl: action.amountMl }, summary: `${action.amountMl} ml water` };
  } else if (action.type === 'log_activity') {
    reply.action = {
      type: 'log_activity',
      params: { type: action.activity, durationMinutes: action.durationMinutes },
      summary: `${action.activity}, ${action.durationMinutes} min`,
    };
  } else {
    const schedule = toSchedule(
      { time: action.time, inMinutes: action.inMinutes, everyMinutes: action.everyMinutes, repeat: action.daily ? 'daily' : undefined },
      new Date(), prefs.timezone,
    );
    if (schedule) {
      reply.action = {
        type: 'create_reminder',
        params: { type: action.reminderType, title: action.title, message: '', schedule, enabled: true, voice: true },
        summary: `${action.title}, ${describeSchedule(schedule, prefs.timezone, lang)}`,
      };
    }
  }
  return reply;
}

/* ---------- actions ---------- */

async function execute(userId: string, action: { type: string; params: any }): Promise<void> {
  const prefs = await getPreferences(userId);
  if (action.type === 'create_reminder') {
    await createReminder(userId, reminderBody.parse(action.params), 'assistant');
  } else if (action.type === 'log_water') {
    await logWater(userId, z.number().int().min(1).max(3000).parse(action.params.amountMl), 'assistant');
  } else if (action.type === 'log_activity') {
    const params = z.object({ type: z.enum(['stand', 'stretch', 'walk']), durationMinutes: z.number().int().min(1).max(600) }).parse(action.params);
    const at = new Date();
    await ActivityLog.create({ ...params, userId, at, localDate: localDate(at, prefs.timezone) });
  } else if (action.type === 'enable_reminder') {
    const reminder = await Reminder.findOne({ userId, systemKey: String(action.params.systemKey) });
    if (!reminder) throw notFound('Reminder');
    reminder.set({ enabled: true, nextTriggerAt: nextOccurrence(reminder.schedule as Schedule, new Date(), prefs.timezone) });
    await reminder.save();
    await writeBackToPreferences(reminder);
  } else {
    throw new AppError(400, 'Unknown action');
  }
}

/** Confirms or rejects a proposed action. Each proposal can be used once. */
export async function resolveAction(userId: string, messageId: string, decision: 'confirm' | 'reject') {
  const status = decision === 'confirm' ? 'confirmed' : 'rejected';
  const message = await ConversationMessage.findOneAndUpdate(
    { _id: messageId, userId, 'action.status': 'pending' },
    { $set: { 'action.status': status } },
    { returnDocument: 'after' },
  );
  if (!message) throw new AppError(409, 'This suggestion is no longer pending');
  if (decision === 'confirm') {
    try {
      await execute(userId, message.action!);
    } catch (err) {
      await ConversationMessage.updateOne({ _id: messageId }, { $set: { 'action.status': 'pending' } });
      throw err;
    }
  }
  return message;
}

/* ---------- conversation ---------- */

export async function handleMessage(
  userId: string,
  input: { text: string; conversationId?: string; source: 'text' | 'voice'; language?: Lang },
) {
  const prefs = await getPreferences(userId);
  // Answer the way the person spoke. A bare "ok" or "Rio" says nothing, so fall back to any stated language.
  const style = detectStyle(input.text);
  const lang: Lang = style === 'ta' ? 'ta' : style === 'tanglish' ? 'tl' : (input.language ?? 'en');
  const now = new Date();
  const expiresAt = prefs.privacy!.keepConversations ? undefined : new Date(now.getTime() + 3_600_000);

  let conversation = input.conversationId
    ? await Conversation.findOne({ _id: input.conversationId, userId })
    : null;
  if (input.conversationId && !conversation) throw notFound('Conversation');
  conversation ??= await Conversation.create({ userId, title: input.text.slice(0, 60), language: base(lang), lastMessageAt: now, expiresAt });

  const previous = (await ConversationMessage.find({ conversationId: conversation._id, userId })
    .sort({ createdAt: -1, _id: -1 }).limit(8).lean()).reverse();
  const userMessage = await ConversationMessage.create({
    userId, conversationId: conversation._id, role: 'user', content: input.text, source: input.source, expiresAt,
  });

  const intent = parseIntent(input.text, now, prefs.timezone);
  const last = previous.at(-1);
  const pending = last?.action?.status === 'pending' ? last : null;
  let reply: Reply | null = null;
  let resolved: unknown = null;

  if (intent?.kind === 'confirm' || intent?.kind === 'reject') {
    if (pending) {
      resolved = await resolveAction(userId, String(pending._id), intent.kind);
      reply = {
        provider: 'rules',
        content: intent.kind === 'confirm'
          ? say(lang, `Done. Saved: ${pending.action!.summary}.`, `முடிந்தது. சேமிக்கப்பட்டது: ${pending.action!.summary}.`, `Aachu. Save panniten: ${pending.action!.summary}.`)
          : say(lang, "Okay, I won't save it.", 'சரி, சேமிக்கவில்லை.', 'Seri, save pannala.'),
      };
    }
  } else if (intent) {
    reply = await answer(userId, prefs, lang, intent);
  }
  reply ??= await askModel(
    userId, prefs, lang, stripWakeWord(input.text) || input.text,
    previous.map((m) => ({ role: m.role, content: m.content })),
  );
  // Small models often answer in English anyway. Safety wording stays exactly as written.
  if (style === 'tanglish' && reply.provider === 'model' && detectStyle(reply.content) === 'en') {
    reply.content = await toTanglish(reply.content, prefs);
  }

  const message = await ConversationMessage.create({
    userId, conversationId: conversation._id, role: 'assistant', content: reply.content, source: input.source,
    provider: reply.provider, action: reply.action, expiresAt,
  });
  await Conversation.updateOne({ _id: conversation._id }, { lastMessageAt: new Date(), expiresAt });

  return {
    conversationId: String(conversation._id),
    userMessage,
    message,
    resolved,
    clientAction: reply.clientAction ?? null,
    speech: { text: reply.content, lang: lang === 'ta' ? 'ta-IN' : 'en-IN' },
  };
}

/* ---------- report narrative ---------- */

const numbersIn = (text: string) => (text.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).map(Number);

/** Every number the model writes must come from the facts it was given. */
export const usesOnlyKnownNumbers = (narrative: string, factText: string) => {
  const known = new Set([...numbersIn(factText), 20]);
  return numbersIn(narrative).every((n) => known.has(n));
};

function reportFacts(report: Report): string {
  const m = report.metrics;
  const lines = [`Period: ${report.period}`, `Wellness score: ${report.score ?? 'none'} of 100`];
  if (m.waterMl != null) lines.push(`Water${report.period === 'weekly' ? ' (daily average)' : ''}: ${m.waterMl} ml`);
  if (m.screenSeconds) lines.push(`Screen time: ${formatDuration(m.screenSeconds)}`);
  if (m.sleepMinutes != null) lines.push(`Sleep: ${formatDuration(m.sleepMinutes * 60)}`);
  for (const i of report.insights) lines.push(`${i.title}: ${i.detail}`);
  return lines.join('\n');
}

export async function narrate(report: Report, prefs: Preferences): Promise<{ narrative: string; note: string }> {
  if (!report.days.some((d) => d.hasData)) return { narrative: '', note: 'Report generated. There is no data to summarise yet.' };
  const data = reportFacts(report);
  try {
    const narrative = await getProvider().chat([
      {
        role: 'system',
        content: `Write a warm ${report.period} wellness summary of at most three sentences in ${prefs.language === 'ta' ? 'Tamil' : 'English'}. ` +
          'Use only the facts given and copy numbers exactly. Do not calculate new numbers. No diagnosis, no markdown. End with one practical suggestion.',
      },
      { role: 'user', content: data },
    ], { model: prefs.ai!.model || undefined, timeoutMs: env.AI_TIMEOUT_MS });
    const echoed = /^(?:Period|Wellness score|Water)\b.*:/m.test(narrative);
    if (!narrative || echoed || !usesOnlyKnownNumbers(narrative, data)) {
      return { narrative: '', note: 'Report generated. The AI summary was discarded because it did not match your data.' };
    }
    return { narrative: narrative.slice(0, 1500), note: '' };
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    return { narrative: '', note: `Report generated without an AI summary: ${err.message}.` };
  }
}
