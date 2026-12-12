import { NextResponse } from 'next/server';
import { seed } from '@/seed';

/**
 * Справочники для экранов входа и каталога: отрасли с типовыми жалобами и типы задач целиком.
 * Тип задачи нужен экрану полностью: по нему строятся вопросы, когда заказчик выбирает задачу из каталога сам.
 */
export async function GET() {
  return NextResponse.json({ industries: seed.industries, solutions: seed.solutions });
}
