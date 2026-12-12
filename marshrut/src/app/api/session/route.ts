import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ChannelSchema, EntryVariantSchema, PersonaSchema, RoleSchema } from '@/contracts';
import { bad, currentSession, trackEvent } from '@/server/session';
import { putSession } from '@/store';

const BodySchema = z.object({
  role: RoleSchema.optional(),
  channel: ChannelSchema.optional(),
  entry: EntryVariantSchema.optional(),
  persona: PersonaSchema.optional(),
  /** true при первом открытии страницы входа: пишет событие visit */
  visit: z.boolean().optional(),
});

export async function GET() {
  return NextResponse.json({ session: await currentSession() });
}

/** Обновляет роль, канал, вариант входа и персону сессии. Параметры входа приходят из адреса: ?role=&channel=&entry= */
export async function POST(request: Request) {
  const body = BodySchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) return bad('Неверные параметры сессии');
  const session = await currentSession();
  const { visit, ...patch } = body.data;
  const next = putSession({ ...session, ...patch });
  if (visit) trackEvent(next, 'visit');
  return NextResponse.json({ session: next });
}
