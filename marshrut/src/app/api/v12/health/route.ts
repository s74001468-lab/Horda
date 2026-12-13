import { NextResponse } from 'next/server';
import { providersStatus } from '@/llm';
import { guarded } from '@/server/visitor';
import { speechEnabled } from '@/services/v12-speech';
import { v12Store } from '@/store/v12';

/** Живость без куки посетителя: health идёт параллельно с me, вторая кука перебила бы первую.
 * Живость: какое хранилище работает и какие модели настроены, есть ли ключ распознавания речи */
export async function GET() {
  return guarded(async () => {
    const store = await v12Store();
    const providers = providersStatus();
    return NextResponse.json({
      ok: true,
      store: store.kind,
      providers: { deepseek: Boolean(providers.deepseek), gigachat: Boolean(providers.gigachat), yandex: Boolean(providers.yandex) },
      speech: speechEnabled(),
    });
  });
}
