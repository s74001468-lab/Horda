import { NextResponse } from 'next/server';
import { REPUTATION_LEVEL_LABELS } from '@/contracts';
import { reliabilityLines } from '@/core/matching';
import { mentoredCount, passportsOf, reputationLine, reputationOf } from '@/core/reputation';
import { seed } from '@/seed';
import { bad, currentSession } from '@/server/session';
import { matchesForTask } from '@/services/task';
import { getTask, passportsFor } from '@/store';

type Context = { params: Promise<{ id: string }> };

/**
 * Три проверенных исполнителя под ТЗ. Счёт считается при чтении из портфолио сида и своей сессии,
 * поэтому подтверждённый результат сразу меняет порядок в подборе. Проверка надёжности идёт в ответе отдельным блоком.
 */
export async function GET(_request: Request, { params }: Context) {
  const task = getTask((await params).id);
  if (!task) return bad('ТЗ не найдено', 404);
  const session = await currentSession();
  const passports = passportsFor(session.id);
  const matches = matchesForTask(task, seed.performers, passports);

  const profile = (id: string) => {
    const performer = seed.performers.find((item) => item.id === id);
    if (!performer) return null;
    const own = passportsOf(id, passports);
    const reputation = reputationOf(own);
    return {
      id: performer.id,
      name: performer.name,
      kind: performer.kind,
      city: performer.city,
      about: performer.about,
      verified_by_association: performer.verified_by_association,
      // Строки проверки по реестрам. У начинающего их нет: за пару отвечает наставник
      reliability: performer.reliability ? reliabilityLines(performer.reliability) : null,
      reliability_checked_at: performer.reliability?.checked_at ?? null,
      can_start_in_days: performer.can_start_in_days,
      is_demo: performer.is_demo,
      level: REPUTATION_LEVEL_LABELS[reputation.level],
      reputation_line: reputationLine(reputation),
      mentored: mentoredCount(id, passports),
      passports: own.map((passport) => ({
        id: passport.id,
        task_title: passport.task_title,
        client: passport.client_consent && passport.client_name ? passport.client_name : passport.client_public,
        kpi: passport.kpi,
        outcome: passport.outcome,
        origin: passport.origin,
      })),
    };
  };

  return NextResponse.json({
    matches: matches.map((match) => ({
      ...match,
      performer: profile(match.performer_id),
      mentor: match.mentor_id ? profile(match.mentor_id) : null,
    })),
  });
}
