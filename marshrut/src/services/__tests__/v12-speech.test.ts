import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPEECH_LIMITS, TranscribeResponseSchema, resetSpeechState, transcribe } from '../v12-speech';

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
