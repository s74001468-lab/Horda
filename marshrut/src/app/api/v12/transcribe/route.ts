import { NextResponse } from 'next/server';
import { guarded, sameOrigin, visitor } from '@/server/visitor';
import { SPEECH_LIMITS, speechEnabled, transcribe } from '@/services/v12-speech';

/** Запас на служебные части multipart сверх самого файла */
const FORM_OVERHEAD = 64 * 1024;

const err = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Распознавание речи: multipart/form-data с полем file (аудио до 8 МБ), ответ { text, seconds }.
 * Без ключей GROQ_API_KEY и AISTUDIO_API_KEY: 503 { error: 'speech_off' }.
 * Запрос без куки посетителя не распознаётся: иначе каждый запрос был бы новым посетителем и дневной предел не работал бы.
 */
export async function POST(request: Request) {
  return guarded(async () => {
    if (!sameOrigin(request)) return err('forbidden', 403);
    const { id, fresh } = await visitor();
    if (!speechEnabled()) return err('speech_off', 503);
    if (fresh) return err('busy', 429);
    const type = request.headers.get('content-type') || '';
    if (!type.toLowerCase().startsWith('multipart/form-data')) return err('no_file', 400);
    // Размер проверяем по заголовку до чтения тела. Без заголовка тело всё равно ограничено проверкой файла ниже
    const length = Number(request.headers.get('content-length') || '0');
    if (length > SPEECH_LIMITS.fileBytes + FORM_OVERHEAD) return err('too_big', 413);
    const form = await request.formData().catch(() => null);
    if (!form) return err('no_file', 400);
    const result = await transcribe(form.get('file'), id);
    // Кто распознавал речь, наружу не отдаём
    const body = 'text' in result.body ? { text: result.body.text, seconds: result.body.seconds } : result.body;
    return NextResponse.json(body, { status: result.status });
  });
}
