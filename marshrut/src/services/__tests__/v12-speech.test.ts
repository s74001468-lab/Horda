import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPEECH_LIMITS, TranscribeResponseSchema, cleanSpeech, resetSpeechState, speechEnabled, transcribe } from '../v12-speech';

/** Заглушка вместо AI Studio: поведение задаётся переменной mode */
let mode: 'ok' | 'key' | 'slow' | 'long' = 'ok';
let seen: { auth?: string; type?: string; body: string }[] = [];
let server: Server;

function stub(req: IncomingMessage, res: ServerResponse) {
  const chunks: Buffer[] = [];
  req.on('data', (c: Buffer) => chunks.push(c));
  req.on('end', () => {
    seen.push({ auth: req.headers.authorization, type: req.headers['content-type'], body: Buffer.concat(chunks).toString('latin1') });
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.url !== '/v1/audio/transcriptions') return send(404, { error: { code: 'not_found', message: 'нет' } });
    if (mode === 'key') return send(401, { error: { code: 'unauthorized', message: 'bad key' } });
    if (mode === 'slow') return setTimeout(() => send(200, { text: 'медленно', usage: { type: 'duration', seconds: 1 } }), 300);
    if (mode === 'long') return send(200, { text: 'а'.repeat(1500), usage: { type: 'duration', seconds: 9 } });
    send(200, { text: '  заявки   теряются вечером ', usage: { type: 'duration', seconds: 4 } });
  });
}

const audio = (bytes = 2048, type = 'audio/webm;codecs=opus') => new Blob([new Uint8Array(bytes)], { type });

beforeAll(async () => {
  server = createServer(stub);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  process.env.AISTUDIO_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

beforeEach(() => {
  mode = 'ok';
  seen = [];
  resetSpeechState();
  process.env.AISTUDIO_API_KEY = 'test-key-not-real';
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  delete process.env.AISTUDIO_API_KEY;
  vi.restoreAllMocks();
});

describe('распознавание речи через AI Studio', () => {
  it('успех: текст, секунды, provider salutespeech; файл и модель уходят в multipart', async () => {
    const r = await transcribe(audio(), 'v1');
    expect(r.status).toBe(200);
    expect(TranscribeResponseSchema.safeParse(r.body).success).toBe(true);
    expect(r.body).toEqual({ text: 'заявки теряются вечером', seconds: 4, provider: 'salutespeech' });
    expect(seen[0].auth).toBe('Bearer test-key-not-real');
    expect(seen[0].type).toMatch(/^multipart\/form-data/);
    expect(seen[0].body).toContain('name="file"');
    expect(seen[0].body).toContain('SaluteSpeech-Recognition');
  });

  it('текст обрезается до 1000 знаков', async () => {
    mode = 'long';
    const r = await transcribe(audio(), 'v1');
    expect(r.ok && r.body.text.length).toBe(SPEECH_LIMITS.textChars);
  });

  it('401 от Сбера: 502 speech_key, ключ не попадает ни в ответ, ни в лог', async () => {
    mode = 'key';
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await transcribe(audio(), 'v1');
    expect(r).toEqual({ ok: false, status: 502, body: { error: 'speech_key' } });
    expect(JSON.stringify(r)).not.toContain('test-key-not-real');
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain('test-key-not-real');
  });

  it('больше трёх запросов одновременно: лишний получает 429 busy', async () => {
    mode = 'slow';
    const all = await Promise.all([1, 2, 3, 4].map((i) => transcribe(audio(), `v${i}`)));
    expect(all.filter((r) => r.status === 200)).toHaveLength(3);
    expect(all.filter((r) => r.status === 429 && !r.ok && r.body.error === 'busy')).toHaveLength(1);
    expect(seen).toHaveLength(3);
    // после ответа места освобождаются
    expect((await transcribe(audio(), 'v5')).status).toBe(200);
  });

  it('дневной предел посетителя: 31-е распознавание отвечает 429 day_limit', async () => {
    for (let i = 0; i < SPEECH_LIMITS.perDay; i++) expect((await transcribe(audio(), 'same')).status).toBe(200);
    expect(await transcribe(audio(), 'same')).toMatchObject({ status: 429, body: { error: 'day_limit' } });
    expect((await transcribe(audio(), 'other')).status).toBe(200);
  });

  it('без ключа: 503 speech_off, к Сберу не ходим', async () => {
    delete process.env.AISTUDIO_API_KEY;
    expect(await transcribe(audio(), 'v1')).toEqual({ ok: false, status: 503, body: { error: 'speech_off' } });
    expect(seen).toHaveLength(0);
  });

  it('файл больше 8 МБ: 413 too_big, к Сберу не ходим', async () => {
    const r = await transcribe(audio(SPEECH_LIMITS.fileBytes + 1), 'v1');
    expect(r).toEqual({ ok: false, status: 413, body: { error: 'too_big' } });
    expect(seen).toHaveLength(0);
  });

  it('не аудио и пустой файл отклоняются', async () => {
    expect((await transcribe(audio(100, 'text/plain'), 'v1')).status).toBe(415);
    expect((await transcribe(audio(0), 'v1')).status).toBe(400);
    expect((await transcribe('строка', 'v1')).status).toBe(400);
    expect((await transcribe(audio(100, 'video/mp4'), 'v1')).status).toBe(200);
  });
});

describe('распознавание речи через Groq', () => {
  let groq: Server;
  let groqMode: 'ok' | 'silence' | 'limit' = 'ok';
  let groqSeen: { auth?: string; body: string }[] = [];

  beforeAll(async () => {
    groq = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        groqSeen.push({ auth: req.headers.authorization, body: Buffer.concat(chunks).toString('latin1') });
        const send = (status: number, body: unknown) => {
          res.writeHead(status, { 'content-type': 'application/json' });
          res.end(JSON.stringify(body));
        };
        if (groqMode === 'limit') return send(429, { error: { message: 'rate limit' } });
        if (groqMode === 'silence')
          return send(200, { text: ' Субтитры сделал DimaTorzok', duration: 5, segments: [{ text: ' Субтитры сделал DimaTorzok', no_speech_prob: 0.9, avg_logprob: -1.2 }] });
        send(200, {
          text: ' Клиенты пишут в WhatsApp. Учет ведем в 1С.',
          duration: 6.4,
          segments: [
            { text: ' Клиенты пишут в WhatsApp.', no_speech_prob: 0.001, avg_logprob: -0.07 },
            { text: ' Учет ведем в 1С.', no_speech_prob: 0.002, avg_logprob: -0.09 },
          ],
        });
      });
    });
    await new Promise<void>((resolve) => groq.listen(0, '127.0.0.1', resolve));
    process.env.GROQ_BASE_URL = `http://127.0.0.1:${(groq.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((resolve) => groq.close(() => resolve())));

  beforeEach(() => {
    groqMode = 'ok';
    groqSeen = [];
    process.env.GROQ_API_KEY = 'groq-test-key-not-real';
  });
  afterEach(() => {
    delete process.env.GROQ_API_KEY;
  });

  it('с ключом Groq голос включён и первым отвечает Groq: модель, язык и файл уходят в multipart', async () => {
    delete process.env.AISTUDIO_API_KEY;
    expect(speechEnabled()).toBe(true);
    const r = await transcribe(audio(4096, 'audio/mp4'), 'v1');
    expect(r.body).toEqual({ text: 'Клиенты пишут в WhatsApp. Учет ведем в 1С.', seconds: 6.4, provider: 'groq' });
    expect(TranscribeResponseSchema.safeParse(r.body).success).toBe(true);
    expect(groqSeen[0].auth).toBe('Bearer groq-test-key-not-real');
    expect(groqSeen[0].body).toContain('whisper-large-v3');
    expect(groqSeen[0].body).toContain('verbose_json');
    expect(groqSeen[0].body).toContain('speech.m4a');
    expect(seen).toHaveLength(0);
  });

  it('тишина: фраза-призрак модели не попадает в поле, текст пустой', async () => {
    groqMode = 'silence';
    const r = await transcribe(audio(), 'v1');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ text: '', provider: 'groq' });
    expect(cleanSpeech({ text: 'Продолжение следует...' })).toBe('');
    expect(cleanSpeech({ text: ' Заявки теряются. Спасибо за просмотр!' })).toBe('Заявки теряются.');
    // в середине речи такие слова человек мог сказать сам: их не трогаем
    expect(cleanSpeech({ text: 'Клиенты пишут спасибо за просмотр квартиры и пропадают.' })).toBe('Клиенты пишут спасибо за просмотр квартиры и пропадают.');
    expect(cleanSpeech({ text: 'Субтитры делал наш монтажёр, это долго. Хотим быстрее.' })).toBe('Субтитры делал наш монтажёр, это долго. Хотим быстрее.');
    expect(cleanSpeech({ text: 'Заявки теряются. Редактор субтитров А.Синецкая Корректор А.Егорова' })).toBe('Заявки теряются.');
    // выдуманный кусок посреди записи убирается целиком, речь вокруг остаётся
    expect(cleanSpeech({ text: '', segments: [{ text: ' Заявки теряются.' }, { text: ' Продолжение следует...' }, { text: ' Нужен учёт.' }] })).toBe('Заявки теряются. Нужен учёт.');
    // длинная цепочка одинаковых выдуманных фраз не подвешивает разбор
    const started = Date.now();
    expect(cleanSpeech({ text: `Нужен учёт. ${'Субтитры сделал DimaTorzok '.repeat(60)}` })).toBe('Нужен учёт.');
    expect(cleanSpeech({ text: `${'Субтитры сделал DimaTorzok '.repeat(20)}а потом заявки теряются` })).toContain('заявки теряются');
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('Groq занят: распознаёт запасной провайдер, без него ответ busy', async () => {
    groqMode = 'limit';
    const viaSber = await transcribe(audio(), 'v1');
    expect(viaSber.body).toMatchObject({ text: 'заявки теряются вечером', provider: 'salutespeech' });
    delete process.env.AISTUDIO_API_KEY;
    const alone = await transcribe(audio(), 'v2');
    expect(alone).toMatchObject({ status: 429, body: { error: 'busy' } });
  });
});

