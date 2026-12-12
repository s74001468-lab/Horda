'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, ErrorNote, ProviderBadge, Shell, SourceBadge } from '@/components/ui';
import type { CardField, DiagnosticFacts, Solution } from '@/contracts';
import { applyAnswer, nextQuestion, progress, runningLoss } from '@/core/diagnostic';
import { DIAG_KEY, api, rub, track } from '@/lib/client';
import { useStored, writeStored } from '@/lib/use-stored';

/**
 * Шаг 1: уточняющие вопросы. Один вопрос на экран, ответы кнопками. Спрашиваем только то, чего нет во фразе.
 * Вопросы ведёт код в браузере (src/core/diagnostic.ts): запросов к серверу и к модели на ответ нет.
 * Цена проблемы появляется, как только хватает данных, и уточняется с каждым ответом.
 * Незавершённые ответы живут в sessionStorage, ТЗ создаёт сервер после последнего ответа.
 */

interface Draft {
  facts: DiagnosticFacts;
  solution: Solution;
  industry_id: string;
  provider: string;
  ms: number;
  hidden: number;
  /** Карточка уже создана: повторный заход на экран ведёт к ней, а не создаёт вторую */
  task_id?: string;
  /** Факты до каждого ответа: шаг назад возвращает предыдущие */
  history?: DiagnosticFacts[];
}

const FIELD_LABELS: Partial<Record<CardField, string>> = {
  hours_per_week: 'Часы в неделю',
  people: 'Людей в процессе',
  error_cost_month_rub: 'Потери в месяц',
  kpi_baseline: 'Показатель сейчас',
  systems: 'Системы',
  budget_rub: 'Бюджет',
  deadline_weeks: 'Срок, недель',
};

export default function Diagnostic() {
  const router = useRouter();
  const raw = useStored(DIAG_KEY);
  const draft = useMemo(() => (raw ? (JSON.parse(raw) as Draft) : null), [raw]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const numberShown = useRef(false);
  const building = useRef(false);

  const question = draft ? nextQuestion(draft.facts, draft.solution) : null;
  const loss = draft ? runningLoss(draft.facts) : null;

  useEffect(() => {
    if (raw === null) router.replace('/');
    else if (draft?.task_id) router.replace(`/t/${draft.task_id}`);
  }, [raw, draft, router]);

  useEffect(() => {
    if (loss != null && draft && !numberShown.current) {
      numberShown.current = true;
      void track('first_number_shown', draft.industry_id);
    }
  }, [loss, draft]);

  useEffect(() => {
    if (!draft || draft.task_id || question || building.current) return;
    building.current = true;
    api<{ task: { id: string } }>('/api/tasks', { body: { facts: draft.facts, industry_id: draft.industry_id } })
      .then((data) => {
        writeStored(DIAG_KEY, JSON.stringify({ ...draft, task_id: data.task.id }));
        router.push(`/t/${data.task.id}`);
      })
      .catch((cause: Error) => {
        building.current = false;
        setError(cause.message);
      });
  }, [draft, question, router, attempt]);

  if (!draft) return <Shell step={1}>{null}</Shell>;

  const answer = (labels: string[]) => {
    if (!question || labels.length === 0) return;
    writeStored(
      DIAG_KEY,
      JSON.stringify({ ...draft, facts: applyAnswer(draft.facts, question, labels), history: [...(draft.history ?? []), draft.facts] }),
    );
    setSelected([]);
  };

  const back = () => {
    const history = draft.history ?? [];
    if (history.length === 0) return;
    writeStored(DIAG_KEY, JSON.stringify({ ...draft, facts: history[history.length - 1], history: history.slice(0, -1) }));
    setSelected([]);
  };

  const state = progress(draft.facts, draft.solution);
  const fromPhrase = (Object.keys(FIELD_LABELS) as CardField[]).filter((field) => draft.facts.sources[field]?.source === 'phrase');

  return (
    <Shell step={1}>
      <Card tone="info">
        <p className="text-sm text-slate-600">Как мы поняли задачу</p>
        {draft.facts.process !== draft.solution.title && <p className="mt-1 text-base font-medium text-slate-900">{draft.facts.process}</p>}
        <p className="mt-1 text-sm text-slate-700">Тип задачи: {draft.solution.title}</p>
        <Link href={`/catalog?v=pick&industry=${draft.industry_id}`} className="inline-flex min-h-9 items-center text-sm text-accent underline">
          Это не моя задача: выбрать из каталога
        </Link>
        {fromPhrase.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1">
            {fromPhrase.map((field) => (
              <li key={field} className="text-sm text-slate-800">
                {FIELD_LABELS[field]}: <SourceBadge source={draft.facts.sources[field]} />
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          <ProviderBadge provider={draft.provider} ms={draft.ms} />
          {draft.hidden > 0 && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">Личные данные закрыты: {draft.hidden}</span>
          )}
        </div>
      </Card>

      <Card tone={loss != null ? 'good' : 'plain'}>
        <p className="text-sm text-slate-600">Процесс обходится компании</p>
        <p className="mt-1 text-2xl font-semibold text-slate-900">{loss != null ? `около ${rub(loss)} в месяц` : 'считаем…'}</p>
        <p className="mt-1 text-xs text-slate-500">Цифра уточняется с каждым ответом. Расчёт покажем в ТЗ.</p>
      </Card>

      {question && (
        <Card>
          <p className="text-xs text-slate-500">
            Вопрос {state.answered + 1} из {state.total}
          </p>
          <h1 className="mt-1 text-lg font-semibold text-slate-900">{question.text}</h1>
          <p className="mt-1 text-sm text-slate-600">{question.hint}</p>
          <div className="mt-3 flex flex-col gap-2">
            {question.options.map((option) =>
              question.kind === 'multi' ? (
                <Button
                  key={option.label}
                  variant="option"
                  aria-pressed={selected.includes(option.label)}
                  onClick={() =>
                    setSelected((current) =>
                      current.includes(option.label) ? current.filter((item) => item !== option.label) : [...current, option.label],
                    )
                  }
                >
                  {option.label}
                </Button>
              ) : (
                <Button key={option.label} variant="option" onClick={() => answer([option.label])}>
                  {option.label}
                </Button>
              ),
            )}
          </div>
          {question.kind === 'multi' && (
            <div className="mt-3">
              <Button onClick={() => answer(selected)} disabled={selected.length === 0}>
                Дальше
              </Button>
            </div>
          )}
          {(draft.history?.length ?? 0) > 0 && (
            <button type="button" onClick={back} className="mt-3 text-sm text-accent underline">
              Изменить предыдущий ответ
            </button>
          )}
        </Card>
      )}

      {!question && !error && (
        <Card>
          <p className="text-base font-medium text-slate-900">Собираю ТЗ и проверяю его полноту…</p>
          <p className="mt-1 text-sm text-slate-600">Обычно это занимает несколько секунд.</p>
        </Card>
      )}

      <ErrorNote message={error} />
      {error && (
        <Button
          variant="secondary"
          onClick={() => {
            setError(null);
            setAttempt((value) => value + 1);
          }}
        >
          Повторить
        </Button>
      )}
    </Shell>
  );
}
