import { NextResponse } from 'next/server';
import { providersStatus } from '@/llm';
import { guarded } from '@/server/visitor';
import { speechEnabled } from '@/services/v12-speech';
import { v12Store } from '@/store/v12';

/** Живость без куки посетителя: health идёт параллельно с me, вторая кука перебила бы первую.
 * Живость: какое хранилище работает, настроена ли модель, есть ли ключ распознавания речи */
export async function GET() {
  return guarded(async () => {
    const store = await v12Store();
    const providers = providersStatus();
    return NextResponse.json({
      ok: true,
      store: store.kind,
      // Названия моделей наружу не отдаём: сайту нужно знать только, есть ли модель
      model: Boolean(providers.deepseek || providers.gigachat || providers.yandex),
      speech: speechEnabled(),
    });
  });
}
