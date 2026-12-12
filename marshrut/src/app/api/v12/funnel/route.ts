import { NextResponse } from 'next/server';
import { guarded, visitorId } from '@/server/visitor';
import { withStore } from '@/store/v12';

/** Живая воронка по сохранённым событиям: только счётчики, без личных данных */
export async function GET() {
  return guarded(async () => {
    await visitorId();
    return NextResponse.json(await withStore((store) => store.funnel()));
  });
}
