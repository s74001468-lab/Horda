import { NextResponse } from 'next/server';
import { FavoritesBodySchema, V12_LIMITS } from '@/contracts/v12';
import { bad, guarded, readJson, visitorId } from '@/server/visitor';
import { withStore } from '@/store/v12';

/** Список избранного целиком: последняя запись побеждает */
export async function PUT(request: Request) {
  return guarded(async () => {
    const id = await visitorId();
    const raw = await readJson(request, V12_LIMITS.bodyBytes);
    if (!raw.ok) return raw.response;
    const body = FavoritesBodySchema.safeParse(raw.data);
    if (!body.success) return bad('Избранное: до 200 id, каждый до 60 знаков');
    const ids = Array.from(new Set(body.data.ids));
    await withStore((store) => store.setFavorites(id, ids));
    return NextResponse.json({ ok: true });
  });
}
