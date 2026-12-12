'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Button, ButtonLink, Card, ErrorNote, Hint, Shell } from '@/components/ui';
import { OUTCOME_LABELS, type Hint as HintData, type Match, type Outcome } from '@/contracts';
import { api, num, rub, track } from '@/lib/client';
import type { CardView } from '@/services/task';

/**
 * Шаг 3: три проверенных исполнителя. В подбор попадает только тот, кто прошёл две проверки:
 * портфолио посмотрел оператор, реестры не показали красных флагов. Проверка надёжности видна на каждой карточке.
 * Вместо звёзд и отзывов: счёт проектов и раскрытые результаты с цифрами было, цель, факт.
 * Цен подбор не называет: заказчик отправляет ТЗ, исполнитель отвечает предложением с ценой и сроком.
 */

interface Profile {
  id: string;
  name: string;
  kind: 'studio' | 'specialist' | 'junior';
  city: string;
  about: string;
  verified_by_association: boolean;
  reliability: string[] | null;
  reliability_checked_at: string | null;
  can_start_in_days: number;
  level: string;
  reputation_line: string;
  mentored: number;
  passports: {
    id: string;
    task_title: string;
    client: string;
    kpi: { metric: string; unit: string; baseline: number; target: number; fact: number };
    outcome: Outcome;
    origin: 'platform' | 'before_platform';
  }[];
}

type Candidate = Match & { performer: Profile | null; mentor: Profile | null };

interface SentRequest {
  id: string;
  performer_id: string;
  state: string;
  state_label: string;
  offer: { price_rub: number; weeks: number; effect_month_rub: number | null; payback_months: number | null } | null;
}

const KIND_LABELS = { studio: 'Компания', specialist: 'Специалист', junior: 'Начинающий специалист' };
const dateRu = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');

export default function MatchesPage() {
  const { id } = useParams<{ id: string }>();
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [view, setView] = useState<CardView | null>(null);
  const [hints, setHints] = useState<HintData[]>([]);
  const [sent, setSent] = useState<SentRequest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [extended, setExtended] = useState(false);
  const [company, setCompany] = useState('');

  const loadSent = useCallback(
    () =>
      api<{ requests: SentRequest[] }>(`/api/requests?task_id=${id}`)
        .then((data) => setSent(data.requests))
        .catch(() => undefined),
    [id],
  );

  useEffect(() => {
    api<{ matches: Candidate[] }>(`/api/tasks/${id}/matches`)
      .then((data) => setCandidates(data.matches))
      .catch((cause: Error) => setError(cause.message));
    api<{ view: CardView; hints: HintData[] }>(`/api/tasks/${id}`)
      .then((data) => {
        setView(data.view);
        setHints(data.hints.filter((item) => item.place === 'performers'));
      })
      .catch(() => undefined);
    void loadSent();
  }, [id, loadSent]);

  const send = async (performerId: string) => {
    setBusy(performerId);
    setError(null);
    try {
      await api('/api/requests', { body: { task_id: id, performer_id: performerId, company: company.trim() || undefined } });
      await loadSent();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const ready = view?.verdict === 'ready';
  // Предложение принято: новые заявки по этому ТЗ не отправляются
  const settled = sent.some((item) => item.state === 'accepted' || item.state === 'done');

  return (
    <Shell step={3}>
      <div>
        <h1 className="text-2xl font-semibold leading-tight text-slate-900">Проверенные исполнители под ваше ТЗ</h1>
        <p className="mt-2 text-base text-slate-600">
          Здесь только те, кто прошёл две проверки: портфолио посмотрел оператор Ассоциации, реестры не показали красных флагов. Отправьте ТЗ одному или всем
          троим: цену и срок каждый назовёт в предложении.
        </p>
      </div>
      {hints.map((hint) => (
        <Hint key={hint.id} hint={hint} onOpen={() => void track('hint_opened')} />
      ))}
      <ErrorNote message={error} />
      {view && !ready && (
        <Card tone="warn">
          <p className="text-sm text-slate-800">
            ТЗ пока закрывает {view.quality_score} из 6 пунктов проверки. Допишите недостающее, и его можно будет отправить исполнителям.
          </p>
        </Card>
      )}
      {ready && !settled && candidates && candidates.length > 0 && (
        <Card>
          <label className="block text-sm text-slate-700" htmlFor="company">
            Ваша компания или ИНН: исполнитель увидит, от кого ТЗ
            <input
              id="company"
              value={company}
              onChange={(event) => setCompany(event.target.value)}
              maxLength={80}
              placeholder="Можно пропустить"
              className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-base"
            />
          </label>
          <p className="mt-1 text-xs text-slate-500">
            В бою по ИНН исполнитель видит проверку заказчика по тем же реестрам. ТЗ получают только выбранные вами исполнители.
          </p>
        </Card>
      )}
      {candidates?.length === 0 && (
        <Card tone="warn">
          <p className="text-sm text-slate-800">
            Под эту задачу проверенных исполнителей пока нет. Вернитесь к ТЗ и запишитесь на консультацию Ассоциации: там помогут найти исполнителя.
          </p>
        </Card>
      )}
      {candidates?.map((candidate, index) => {
        const performer = candidate.performer;
        if (!performer) return null;
        const shown = candidate.mentor ?? performer;
        // Живая заявка важнее закрытой: после отзыва и правки ТЗ исполнителю можно отправить снова
        const mine = sent.filter((item) => item.performer_id === candidate.performer_id);
        const request = mine.find((item) => item.state !== 'declined') ?? null;
        const declined = !request && mine.length > 0;
        return (
          <Card key={candidate.performer_id}>
            <p className="text-xs text-slate-500">
              {candidate.mentor
                ? 'Пара: начинающий специалист с наставником'
                : `Место ${candidates.slice(0, index + 1).filter((item) => !item.mentor).length} · ${KIND_LABELS[performer.kind]}`}{' '}
              · {performer.city}
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-slate-900">
              {performer.name}
              {candidate.mentor ? ` + ${candidate.mentor.name}` : ''}
            </h2>
            {candidate.mentor && <p className="mt-1 text-xs text-slate-500">Договор заключает наставник, проверки и счёт результатов относятся к нему</p>}
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-900">Проверка надёжности пройдена</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{shown.level}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{shown.reputation_line}</span>
            </div>
            <p className="mt-2 text-sm text-slate-700">Специализация: {performer.about.charAt(0).toLowerCase() + performer.about.slice(1)}</p>
            <p className="mt-2 text-sm text-slate-900">{candidate.explanation}</p>

            {shown.reliability && (
              <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm">
                <p className="font-medium text-slate-900">Проверка надёжности</p>
                <ul className="mt-1 flex flex-col gap-0.5 text-slate-800">
                  <li>✓ Портфолио проверил оператор Ассоциации</li>
                  {shown.reliability.map((line) => (
                    <li key={line}>✓ {line}</li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-slate-500">
                  Реестры проверены {shown.reliability_checked_at ? dateRu(shown.reliability_checked_at) : 'при регистрации'}. В прототипе данные демонстрационные.
                </p>
              </div>
            )}

            {shown.passports.length > 0 && (
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer font-medium text-slate-800">Внедрения с подтверждённым результатом: {shown.passports.length}</summary>
                <ul className="mt-2 flex flex-col gap-2">
                  {shown.passports.map((passport) => (
                    <li key={passport.id} className="rounded-xl bg-slate-50 p-2">
                      <p className="font-medium text-slate-900">{passport.task_title}</p>
                      <p className="text-slate-600">{passport.client}</p>
                      <p className="text-slate-800">
                        {passport.kpi.metric}: было {num(passport.kpi.baseline)}, цель {num(passport.kpi.target)}, факт {num(passport.kpi.fact)} {passport.kpi.unit}
                      </p>
                      <p className="text-xs text-slate-500">
                        {OUTCOME_LABELS[passport.outcome]}
                        {passport.origin === 'before_platform' ? ' · проект до площадки, подтверждён звонком заказчику' : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              </details>
            )}

            <div className="mt-3">
              {request ? (
                <>
                  {request.offer && request.state !== 'declined' && (
                    <p className="mb-2 text-sm font-medium text-slate-900">
                      Предложение: {rub(request.offer.price_rub)}, срок {request.offer.weeks} нед.
                      {request.offer.payback_months != null ? ` Окупаемость около ${num(request.offer.payback_months)} мес.` : ''}
                    </p>
                  )}
                  <ButtonLink href={`/r/${request.id}`} variant="secondary">
                    Открыть заявку: {request.state_label.toLowerCase()}
                  </ButtonLink>
                </>
              ) : (
                <>
                  {declined && <p className="mb-2 text-xs text-slate-500">Прошлая заявка этому исполнителю закрыта отказом.</p>}
                  {!settled && (
                    <Button onClick={() => send(candidate.performer_id)} disabled={!ready || busy != null}>
                      {busy === candidate.performer_id ? 'Отправляю…' : declined ? 'Отправить ТЗ ещё раз' : 'Отправить ТЗ этому исполнителю'}
                    </Button>
                  )}
                </>
              )}
            </div>
          </Card>
        );
      })}
      {candidates && candidates.length > 0 && (
        <Card>
          <p className="text-sm font-semibold text-slate-900">Нужно больше вариантов</p>
          <p className="mt-1 text-sm text-slate-700">
            Три исполнителя и ТЗ бесплатны. Расширенный подбор платный: семь исполнителей и полный отчёт о надёжности по каждому. В прототипе он не
            подключён, мы только считаем, скольким он нужен.
          </p>
          <div className="mt-3">
            <Button
              variant="secondary"
              disabled={extended}
              onClick={() => {
                void track('extended_requested');
                setExtended(true);
              }}
            >
              {extended ? 'Записали ваш интерес' : 'Хочу расширенный подбор'}
            </Button>
          </div>
        </Card>
      )}
      <Link href={`/t/${id}`} className="inline-flex min-h-9 items-center justify-center text-sm text-accent underline">
        Вернуться к ТЗ
      </Link>
      <p className="text-xs text-slate-500">Исполнители, их проверки и результаты в прототипе демонстрационные.</p>
    </Shell>
  );
}
