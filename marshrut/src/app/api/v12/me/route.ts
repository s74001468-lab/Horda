import { NextResponse } from 'next/server';
import type { MeResponse } from '@/contracts/v12';
import { guarded, visitorId } from '@/server/visitor';
import { withStore } from '@/store/v12';

/** Что сервер помнит о посетителе: избранное и сохранённый запрос */
export async function GET() {
  return guarded(async () => {
    const id = await visitorId();
    const answer = await withStore(async (store): Promise<MeResponse> => {
      await store.touchVisitor(id);
      const [favorites, saved] = await Promise.all([store.getFavorites(id), store.getRequest(id)]);
      return { favorites, request: saved?.snapshot ?? null, requestAt: saved?.at ?? null };
    });
    return NextResponse.json(answer);
  });
}
