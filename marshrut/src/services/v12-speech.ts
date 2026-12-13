import { z } from 'zod';

/**
 * Распознавание речи версии 12. Первым идёт Groq (модель whisper-large-v3, ключ GROQ_API_KEY),
 * запасным AI Studio Сбера (SaluteSpeech, ключ AISTUDIO_API_KEY). Хватает любого одного ключа.
 * Ключи никогда не попадают в ответ и в лог.
 * Пределы держатся в памяти процесса (globalThis): не больше 3 распознаваний одновременно,
 * не больше 40 распознаваний на посетителя в сутки.
 */

export const SPEECH_LIMITS = {
  fileBytes: 8 * 1024 * 1024,
  concurrent: 3,
  perDay: 40,
  /** На весь процесс за сутки: квоты провайдеров общие на всех посетителей */
  totalPerDay: 3000,
  /** На одну попытку у провайдера */
  timeoutMs: 20_000,
  /** На всё распознавание вместе с запасным провайдером: nginx ждёт ответ 40 секунд */
  totalMs: 34_000,
  textChars: 1000,
} as const;

const DEFAULT_BASE = 'https://api.aistudio.giga.chat';
const MODEL = 'SaluteSpeech-Recognition';
const GROQ_BASE = 'https://api.groq.com/openai';
const GROQ_MODEL = 'whisper-large-v3';

const ALLOWED_TYPE = /^(audio\/[a-z0-9.+-]+|video\/webm|video\/mp4)$/;

/** Ответ Сбера: { text, usage: { type, seconds } } */
const SberReplySchema = z.object({
  text: z.string(),
  usage: z.object({ seconds: z.number().nonnegative().optional() }).partial().optional(),
});

/** Ответ Groq в виде verbose_json: текст целиком, длительность и куски с оценкой, была ли в них речь */
const GroqReplySchema = z.object({
  text: z.string(),
  duration: z.number().nonnegative().optional(),
  segments: z
    .array(z.object({ text: z.string(), no_speech_prob: z.number().optional(), avg_logprob: z.number().optional(), compression_ratio: z.number().optional() }))
    .optional(),
});
type GroqReply = z.infer<typeof GroqReplySchema>;

export const TranscribeResponseSchema = z.object({
  /** Пустая строка: запись дошла, но речи в ней не слышно */
  text: z.string().max(SPEECH_LIMITS.textChars),
  seconds: z.number().nonnegative(),
  provider: z.enum(['groq', 'salutespeech']),
});
export type TranscribeResponse = z.infer<typeof TranscribeResponseSchema>;

export type SpeechErrorCode = 'speech_off' | 'busy' | 'day_limit' | 'too_big' | 'no_file' | 'bad_type' | 'speech_key' | 'speech_failed';
export type SpeechResult = { ok: true; status: 200; body: TranscribeResponse } | { ok: false; status: number; body: { error: SpeechErrorCode } };

type SpeechState = { active: number; days: Map<string, { day: string; count: number }> };
const g = globalThis as typeof globalThis & { __v12Speech?: SpeechState };
const state = (): SpeechState => (g.__v12Speech ??= { active: 0, days: new Map() });

/** Сброс счётчиков: для тестов */
export function resetSpeechState() {
  g.__v12Speech = { active: 0, days: new Map() };
}

export const speechEnabled = () => Boolean(process.env.GROQ_API_KEY?.trim() || process.env.AISTUDIO_API_KEY?.trim());

const fail = (status: number, error: SpeechErrorCode): SpeechResult => ({ ok: false, status, body: { error } });

const today = () => new Date().toISOString().slice(0, 10);

/** Берёт одно распознавание из дневного запаса посетителя. false: запас исчерпан */
function takeDay(visitor: string): boolean {
  const days = state().days;
  const d = today();
  const g = globalThis as typeof globalThis & { __v12SpeechTotal?: { day: string; count: number } };
  const total = (g.__v12SpeechTotal ??= { day: d, count: 0 });
  if (total.day !== d) {
    total.day = d;
    total.count = 0;
  }
  if (total.count >= SPEECH_LIMITS.totalPerDay) return false;
  total.count += 1;
  const row = days.get(visitor);
  if (!row || row.day !== d) {
    if (days.size > 50_000) for (const [k, v] of days) if (v.day !== d) days.delete(k);
    days.set(visitor, { day: d, count: 1 });
    return true;
  }
  if (row.count >= SPEECH_LIMITS.perDay) return false;
  row.count += 1;
  return true;
}

const extFor = (type: string) => {
  const t = type.split(';')[0];
  if (t.endsWith('/webm')) return 'webm';
  if (t.endsWith('/mp4') || t === 'audio/x-m4a' || t === 'audio/m4a') return 'm4a';
  if (t === 'audio/ogg') return 'ogg';
  if (t === 'audio/wav' || t === 'audio/x-wav' || t === 'audio/wave') return 'wav';
  if (t === 'audio/flac' || t === 'audio/x-flac') return 'flac';
  if (t === 'audio/mpeg' || t === 'audio/mp3') return 'mp3';
  return 'bin';
};

/** Проверка файла до обращения к провайдеру */
export function checkAudio(file: unknown): SpeechResult | null {
  if (!(file instanceof Blob) || file.size === 0) return fail(400, 'no_file');
  if (file.size > SPEECH_LIMITS.fileBytes) return fail(413, 'too_big');
  const type = (file.type || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_TYPE.test(type)) return fail(415, 'bad_type');
  return null;
}

/** Фразы, которые модель дописывает на тишине и шуме: в записи их никто не говорил */
const GHOST =
  'субтитры\\s+(?:сделал|создавал|подготовил|делал)\\s+\\S+|редактор субтитров(?:\\s+[а-яё]\\.\\s*[а-яё]+)?|корректор\\s+[а-яё]\\.\\s*[а-яё]+|dimatorzok|продолжение следует|спасибо за просмотр|подписывайтесь на (?:мой |наш )?канал|thanks? for watching|thank you for watching';
/** Одна такая фраза в самом конце текста. Без вложенных повторов: на длинной цепочке одинаковых фраз выражение не зависает */
const GHOST_TAIL = new RegExp(`(?:${GHOST})[\\s.,!?…-]*$`, 'i');
/** Снимает фразы-призраки с конца текста, по одной. В середине речи их не трогаем: человек мог сказать это сам */
function dropGhostTail(text: string): string {
  let rest = text;
  for (let step = 0; step < 200; step++) {
    const next = rest.replace(GHOST_TAIL, '').replace(/[\s,-]+$/, '');
    if (next === rest) break;
    rest = next;
  }
  return rest;
}
const hasWords = (text: string) => /[а-яёa-z0-9]{2}/i.test(text);

/**
 * Текст из ответа Groq. Кусок выбрасывается, если модель сама считает, что речи в нём нет,
 * или если он состоит из повторов (признак выдумки на шуме). Фразы-призраки убираются.
 */
export function cleanSpeech(reply: GroqReply): string {
  const parts = reply.segments?.length
    ? reply.segments
        .filter((part) => !((part.no_speech_prob ?? 0) > 0.6 && (part.avg_logprob ?? 0) < -0.7) && !((part.compression_ratio ?? 0) > 2.6))
        .map((part) => part.text)
        // кусок целиком из фраз-призраков модель выдумала на тишине
        .filter((part) => hasWords(dropGhostTail(part)))
    : [reply.text];
  const text = dropGhostTail(parts.join(' '))
    .replace(/\s+/g, ' ')
    // от вырезанной фразы остаются осиротевшие знаки: приклеиваем их к тексту и убираем повторы
    .replace(/\s+([.!?…,])/g, '$1')
    .replace(/([.!?…])[.!?…,]+/g, '$1')
    .replace(/^[\s.,!?…-]+/, '')
    .trim();
  return hasWords(text) ? text.slice(0, SPEECH_LIMITS.textChars).trim() : '';
}

type Attempt = { ok: true; text: string; seconds: number } | { ok: false; status: number; error: SpeechErrorCode };
type Asker = (audio: Blob, name: string, key: string, signal: AbortSignal) => Promise<Attempt>;

const no = (status: number, error: SpeechErrorCode): Attempt => ({ ok: false, status, error });

/** Groq: распознавание whisper-large-v3, ответ с кусками и длительностью */
const askGroq: Asker = async (audio, name, key, signal) => {
  const base = (process.env.GROQ_BASE_URL?.trim() || GROQ_BASE).replace(/\/+$/, '');
  const form = new FormData();
  form.append('file', audio, name);
  form.append('model', process.env.GROQ_SPEECH_MODEL?.trim() || GROQ_MODEL);
  form.append('temperature', '0');
  form.append('response_format', 'verbose_json');
  form.append('language', 'ru');
  const res = await fetch(`${base}/v1/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, body: form, signal });
  if (res.status === 401 || res.status === 403) {
    console.error('[v12 speech] Groq отклонил ключ, статус', res.status);
    return no(502, 'speech_key');
  }
  if (res.status === 429) {
    console.warn('[v12 speech] Groq ответил 429');
    return no(429, 'busy');
  }
  if (!res.ok) {
    console.error('[v12 speech] Groq ответил статусом', res.status);
    return no(502, 'speech_failed');
  }
  const parsed = GroqReplySchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) {
    console.error('[v12 speech] ответ Groq не по форме');
    return no(502, 'speech_failed');
  }
  return { ok: true, text: cleanSpeech(parsed.data), seconds: parsed.data.duration ?? 0 };
};

/** AI Studio Сбера: SaluteSpeech */
const askSber: Asker = async (audio, name, key, signal) => {
  const base = (process.env.AISTUDIO_BASE_URL?.trim() || DEFAULT_BASE).replace(/\/+$/, '');
  const form = new FormData();
  form.append('file', audio, name);
  form.append('model', MODEL);
  const res = await fetch(`${base}/v1/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, body: form, signal });
  if (res.status === 401 || res.status === 403) {
    console.error('[v12 speech] Сбер отклонил ключ AI Studio, статус', res.status);
    return no(502, 'speech_key');
  }
  if (res.status === 429) {
    console.warn('[v12 speech] Сбер ответил 429');
    return no(429, 'busy');
  }
  if (!res.ok) {
    console.error('[v12 speech] Сбер ответил статусом', res.status);
    return no(502, 'speech_failed');
  }
  const parsed = SberReplySchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) {
    console.error('[v12 speech] ответ Сбера не по форме');
    return no(502, 'speech_failed');
  }
  const text = parsed.data.text.replace(/\s+/g, ' ').trim().slice(0, SPEECH_LIMITS.textChars);
  return { ok: true, text, seconds: parsed.data.usage?.seconds ?? 0 };
};

/** Провайдеры с ключами, в порядке обращения */
function askers(): { name: TranscribeResponse['provider']; key: string; ask: Asker }[] {
  const groq = process.env.GROQ_API_KEY?.trim();
  const sber = process.env.AISTUDIO_API_KEY?.trim();
  return [...(groq ? [{ name: 'groq' as const, key: groq, ask: askGroq }] : []), ...(sber ? [{ name: 'salutespeech' as const, key: sber, ask: askSber }] : [])];
}

/** Распознаёт аудио посетителя. Никогда не бросает исключений */
export async function transcribe(file: unknown, visitor: string): Promise<SpeechResult> {
  const list = askers();
  if (!list.length) return fail(503, 'speech_off');
  const bad = checkAudio(file);
  if (bad) return bad;
  const audio = file as Blob;

  const s = state();
  if (s.active >= SPEECH_LIMITS.concurrent) return fail(429, 'busy');
  if (!takeDay(visitor)) return fail(429, 'day_limit');

  const name = file instanceof File && file.name ? file.name : `speech.${extFor(audio.type)}`;
  s.active += 1;
  const started = Date.now();
  let lost = { status: 502, error: 'speech_failed' as SpeechErrorCode };
  try {
    for (const provider of list) {
      const left = SPEECH_LIMITS.totalMs - (Date.now() - started);
      if (left < 2_000) break;
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), Math.min(SPEECH_LIMITS.timeoutMs, left));
      const from = Date.now();
      let got: Attempt;
      try {
        got = await provider.ask(audio, name, provider.key, ctl.signal);
      } catch (error) {
        const aborted = (error as Error).name === 'AbortError';
        console.error('[v12 speech]', provider.name, aborted ? `таймаут ${Date.now() - from} мс` : 'сбой сети');
        got = no(502, 'speech_failed');
      } finally {
        clearTimeout(timer);
      }
      if (got.ok) return { ok: true, status: 200, body: { text: got.text, seconds: got.seconds, provider: provider.name } };
      lost = { status: got.status, error: got.error };
    }
    return fail(lost.status, lost.error);
  } finally {
    s.active -= 1;
  }
}
