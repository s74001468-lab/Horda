import { z } from 'zod';

/**
 * Распознавание речи версии 12 через AI Studio Сбера (SaluteSpeech).
 * Ключ только из AISTUDIO_API_KEY: никогда не попадает в ответ и в лог.
 * Пределы держатся в памяти процесса (globalThis): не больше 3 запросов к Сберу одновременно,
 * не больше 30 распознаваний на посетителя в сутки.
 */

export const SPEECH_LIMITS = {
  fileBytes: 8 * 1024 * 1024,
  concurrent: 3,
  perDay: 30,
  timeoutMs: 25_000,
  textChars: 1000,
} as const;

const DEFAULT_BASE = 'https://api.aistudio.giga.chat';
const MODEL = 'SaluteSpeech-Recognition';

const ALLOWED_TYPE = /^(audio\/[a-z0-9.+-]+|video\/webm|video\/mp4)$/;

/** Ответ Сбера: { text, usage: { type, seconds } } */
const SberReplySchema = z.object({
  text: z.string(),
  usage: z.object({ seconds: z.number().nonnegative().optional() }).partial().optional(),
});

export const TranscribeResponseSchema = z.object({
  text: z.string().max(SPEECH_LIMITS.textChars),
  seconds: z.number().nonnegative(),
  provider: z.literal('salutespeech'),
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

export const speechEnabled = () => Boolean(process.env.AISTUDIO_API_KEY?.trim());

const fail = (status: number, error: SpeechErrorCode): SpeechResult => ({ ok: false, status, body: { error } });

const today = () => new Date().toISOString().slice(0, 10);

/** Берёт одно распознавание из дневного запаса посетителя. false: запас исчерпан */
function takeDay(visitor: string): boolean {
  const days = state().days;
  const d = today();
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

/** Проверка файла до обращения к Сберу */
export function checkAudio(file: unknown): SpeechResult | null {
  if (!(file instanceof Blob) || file.size === 0) return fail(400, 'no_file');
  if (file.size > SPEECH_LIMITS.fileBytes) return fail(413, 'too_big');
  const type = (file.type || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_TYPE.test(type)) return fail(415, 'bad_type');
  return null;
}

/** Распознаёт аудио посетителя. Никогда не бросает исключений */
export async function transcribe(file: unknown, visitor: string): Promise<SpeechResult> {
  const key = process.env.AISTUDIO_API_KEY?.trim();
  if (!key) return fail(503, 'speech_off');
  const bad = checkAudio(file);
  if (bad) return bad;
  const audio = file as Blob;

  const s = state();
  if (s.active >= SPEECH_LIMITS.concurrent) return fail(429, 'busy');
  if (!takeDay(visitor)) return fail(429, 'day_limit');

  const base = (process.env.AISTUDIO_BASE_URL?.trim() || DEFAULT_BASE).replace(/\/+$/, '');
  const form = new FormData();
  const name = file instanceof File && file.name ? file.name : `speech.${extFor(audio.type)}`;
  form.append('file', audio, name);
  form.append('model', MODEL);

  s.active += 1;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), SPEECH_LIMITS.timeoutMs);
  const started = Date.now();
  try {
    const res = await fetch(`${base}/v1/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      body: form,
      signal: ctl.signal,
    });
    if (res.status === 401 || res.status === 403) {
      console.error('[v12 speech] Сбер отклонил ключ AI Studio, статус', res.status);
      return fail(502, 'speech_key');
    }
    if (res.status === 429) {
      console.warn('[v12 speech] Сбер ответил 429');
      return fail(429, 'busy');
    }
    if (!res.ok) {
      console.error('[v12 speech] Сбер ответил статусом', res.status);
      return fail(502, 'speech_failed');
    }
    const parsed = SberReplySchema.safeParse(await res.json().catch(() => null));
    if (!parsed.success) {
      console.error('[v12 speech] ответ Сбера не по форме');
      return fail(502, 'speech_failed');
    }
    const text = parsed.data.text.replace(/\s+/g, ' ').trim().slice(0, SPEECH_LIMITS.textChars);
    const seconds = parsed.data.usage?.seconds ?? 0;
    return { ok: true, status: 200, body: { text, seconds, provider: 'salutespeech' } };
  } catch (error) {
    const aborted = (error as Error).name === 'AbortError';
    console.error('[v12 speech]', aborted ? `таймаут ${Date.now() - started} мс` : 'сбой сети при обращении к Сберу');
    return fail(502, 'speech_failed');
  } finally {
    clearTimeout(timer);
    s.active -= 1;
  }
}
