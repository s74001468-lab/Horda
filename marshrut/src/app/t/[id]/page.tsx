'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, ButtonLink, Card, ErrorNote, Hint, ProviderBadge, Shell, SourceBadge } from '@/components/ui';
import { QUALITY_KEYS, QUALITY_LABELS, type EditableField, type Hint as HintData, type TaskCard } from '@/contracts';
import { DIAG_KEY, api, num, rub, track } from '@/lib/client';
import { useStored, writeStored } from '@/lib/use-stored';
import type { CardView } from '@/services/task';

/**
 * Шаг 2: ТЗ на одну страницу. Открывается по ссылке без входа: его пересылают директору, сотруднику и исполнителю.
 * Сверху вывод и проверка качества по шести пунктам: площадка сама проверяет ТЗ, которое выдала.
 * У каждого числа видно происхождение, любое число правится на месте.
 * Цены площадка не называет: показывает бюджет заказчика и ориентир по похожим проектам.
 */

interface Payload {
  task: TaskCard;
  view: CardView;
  hints: HintData[];
  /** ТЗ лежит у исполнителя: числа не правятся */
  frozen?: boolean;
}

const VERDICT_TONE = { ready: 'good', need_details: 'warn', it_diagnostics: 'info' } as const;

function Row({
  label,
  value,
  field,
  payload,
  onEdit,
}: {
  label: string;
  value: string;
  field?: EditableField;
  payload?: Payload;
  onEdit?: (field: EditableField, value: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const locked = payload?.frozen === true;
  return (
    <div className="border-b border-slate-100 py-2 last:border-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-sm text-slate-600">{label}</span>
        <span className="whitespace-nowrap text-right text-base font-medium text-slate-900">{value}</span>
      </div>
      {field && payload && onEdit && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <SourceBadge source={payload.task.facts.sources[field]} />
          {!editing && !locked && (
            <button type="button" className="inline-flex min-h-9 items-center px-1 text-sm text-accent underline" onClick={() => setEditing(true)}>
              {payload.task.facts[field] == null ? 'вписать' : 'поправить'}
            </button>
          )}
          {editing && (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const cleaned = text.replace(/\s/g, '').replace(',', '.');
                const parsed = Number(cleaned);
                // Пустое поле не превращается в ноль: правка просто закрывается. Слова вместо числа получают подсказку
                if (cleaned !== '' && !(Number.isFinite(parsed) && parsed >= 0)) {
                  setInvalid(true);
                  return;
                }
                if (cleaned !== '') onEdit(field, parsed);
                setInvalid(false);
                setEditing(false);
              }}
            >
              <input
                autoFocus
                inputMode="decimal"
                value={text}
                onChange={(event) => setText(event.target.value)}
                className="h-9 w-28 rounded-lg border border-slate-300 px-2 text-sm"
                aria-label={`Новое значение: ${label}`}
              />
              <button type="submit" className="h-9 rounded-lg bg-accent px-3 text-sm text-white">
                Сохранить
              </button>
            </form>
          )}
          {editing && invalid && <span className="text-xs text-red-700">Введите число цифрами, например 2 или 1,5</span>}
        </div>
      )}
    </div>
  );
}

/** ТЗ текстом: его можно вставить в письмо или мессенджер любому исполнителю */
const months = (value: number) => `${num(value)} мес.`;

/** Строка блока эффекта: подпись сверху, значение под ней. Длинное значение не наезжает на подпись на узком экране */
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-t border-emerald-200 py-2">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="text-base font-semibold text-slate-900">{value}</p>
    </div>
  );
}

/** Окупаемость словами: по бюджету заказчика или вилкой по ориентиру цены */
function paybackText(effect: CardView['effect']): string | null {
  if (effect.payback_months != null) return `около ${months(effect.payback_months)} при вашем бюджете`;
  if (effect.payback_range) {
    const { min, max } = effect.payback_range;
    return min === max ? `около ${months(min)} по ориентиру цены` : `от ${num(min)} до ${months(max)} по ориентиру цены`;
  }
  return null;
}

/** Слова заказчика. Задача, выбранная из каталога без своей фразы, несёт в этом поле название типа: это не его слова, строка не показывается */
function ownWords(task: TaskCard, view: CardView): string | null {
  const words = task.facts.source_phrase || task.facts.process;
  return words && words !== view.solution.title ? words : null;
}

function briefText(task: TaskCard, view: CardView): string {
  const lines = [
    `ТЗ: ${task.title}`,
    task.company_label ? `Заказчик: ${task.company_label}` : null,
    '',
    task.summary,
    ownWords(task, view) ? `Словами заказчика: ${ownWords(task, view)}` : null,
    '',
    `Цель: ${task.kpi_wording}`,
    task.kpi.baseline != null && task.kpi.target != null
      ? `${task.kpi.metric}: сейчас ${num(task.kpi.baseline)} ${task.kpi.unit}, нужно ${num(task.kpi.target)} ${task.kpi.unit}`
      : null,
    `Откуда берётся цифра: ${task.kpi.data_source}`,
    view.potential.loss_month_rub != null ? `Цена проблемы: около ${rub(view.potential.loss_month_rub)} в месяц` : null,
    view.effect.month_rub != null ? `Эффект при достижении цели: до ${rub(view.effect.month_rub)} в месяц${view.effect.hours_week != null ? `, из них до ${num(view.effect.hours_week)} ч в неделю высвобожденного времени` : ''}` : null,
    paybackText(view.effect) ? `Окупаемость: ${paybackText(view.effect)}` : null,
    `Как измерим результат: ${view.effect.measure}`,
    `Системы с данными: ${task.facts.systems.length > 0 ? task.facts.systems.join(', ') : 'не названы'}`,
    `Бюджет: ${task.facts.budget_rub != null ? `до ${rub(task.facts.budget_rub)}` : 'не назван'}`,
    `Срок: ${task.facts.deadline_weeks != null ? `${num(task.facts.deadline_weeks)} нед.` : 'не назван'}`,
    '',
    `Проверка ТЗ: ${view.quality_score} из 6`,
  ];
  return lines.filter((line) => line !== null).join('\n');
}

export default function TaskPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const rawDraft = useStored(DIAG_KEY);
  // Черновик этого браузера: он есть только у того, кто сам прошёл вопросы и получил это ТЗ
  const ownDraft = useMemo(() => {
    try {
      const draft = rawDraft ? (JSON.parse(rawDraft) as { task_id?: string; history?: unknown[] }) : null;
      return draft?.task_id === id && (draft.history?.length ?? 0) > 0 ? draft : null;
    } catch {
      return null;
    }
  }, [rawDraft, id]);
  const [payload, setPayload] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    api<Payload>(`/api/tasks/${id}`)
      .then(setPayload)
      .catch((cause: Error) => setError(cause.message));
  }, [id]);

  const edit = useCallback(
    (field: EditableField, value: number) => {
      setError(null);
      api<Payload>(`/api/tasks/${id}`, { method: 'PATCH', body: { field, value } })
        .then(setPayload)
        .catch((cause: Error) => setError(cause.message));
    },
    [id],
  );

  if (error && !payload) {
    return (
      <Shell step={2}>
        <ErrorNote message={error} />
        <Link href="/" className="text-accent underline">
          Начать заново
        </Link>
      </Shell>
    );
  }
  if (!payload) return <Shell step={2}>{null}</Shell>;

  const { task, view, hints } = payload;
  const { potential } = view;
  const missingKeys = view.missing.map((item) => item.key);
  const opened = () => void track('hint_opened', task.industry_id);
  const lossesHint = hints.find((item) => item.place === 'losses');

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNote(done);
    } catch {
      setNote(`Скопируйте вручную: ${text.slice(0, 300)}`);
    }
    void track('card_shared', task.industry_id);
  };

  /** Возврат к последнему вопросу: ответ отменяется, после нового ответа соберётся новое ТЗ */
  const reopen = () => {
    if (!ownDraft?.history) return;
    const history = ownDraft.history;
    writeStored(DIAG_KEY, JSON.stringify({ ...ownDraft, task_id: undefined, facts: history[history.length - 1], history: history.slice(0, -1) }));
    router.push('/d');
  };

  return (
    <Shell step={2}>
      <div>
        <p className="text-xs text-slate-500">
          ТЗ, версия {task.version}
          {task.company_label ? ` · ${task.company_label}` : ''}
        </p>
        <h1 className="mt-1 text-2xl font-semibold leading-tight text-slate-900">{task.title}</h1>
        <p className="mt-2 text-base text-slate-700">{task.summary}</p>
        {ownWords(task, view) && <p className="mt-2 text-sm text-slate-500">Словами заказчика: {ownWords(task, view)}</p>}
        <div className="mt-2">
          <ProviderBadge provider={task.text_by} kind="text" />
        </div>
      </div>

      <Card tone={VERDICT_TONE[view.verdict]}>
        <p className="text-sm font-semibold text-slate-900">{view.verdict_title}</p>
        <p className="mt-1 text-sm text-slate-800">{view.verdict_text}</p>
      </Card>

      <Card tone={view.effect.month_rub != null ? 'good' : 'plain'}>
        <p className="text-sm text-slate-600">Экономический эффект в месяц при достижении цели</p>
        {view.effect.month_rub != null ? (
          <>
            <p className="mt-1 text-3xl font-semibold text-slate-900">до {rub(view.effect.month_rub)}</p>
            <div className="mt-2">
              {view.effect.direct_month_rub != null && <Fact label="Деньгами: меньше прямых потерь" value={`до ${rub(view.effect.direct_month_rub)} в мес.`} />}
              {view.effect.hours_week != null && (
                <Fact
                  label="Временем: высвобождается"
                  value={`до ${num(view.effect.hours_week)} ч в неделю${view.effect.time_month_rub != null ? `, это ${rub(view.effect.time_month_rub)} в мес.` : ''}`}
                />
              )}
              <Fact label="Окупаемость вложений" value={paybackText(view.effect) ?? 'назовите бюджет ниже'} />
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Оценка сверху: потери уходят в той же доле, в какой улучшается показатель, на {view.effect.share_pct}%.
              {view.effect.basis === 'typical' ? ' Текущее значение показателя не названо, поэтому взято типичное улучшение для таких задач.' : ''} Цель и цену
              подтверждает исполнитель в своём предложении.
            </p>
          </>
        ) : (
          <p className="mt-1 text-sm text-slate-700">
            Впишите часы или потери ниже: здесь появится эффект в рублях и срок окупаемости. Типичное улучшение показателя для таких задач: {view.effect.share_pct}%.
          </p>
        )}
        <p className="mt-2 text-xs text-slate-500">Как измерим: {view.effect.measure}</p>
      </Card>

      <Card>
        <p className="text-sm font-semibold text-slate-900">Проверка ТЗ: {view.quality_score} из 6</p>
        <ul className="mt-2 flex flex-col gap-1">
          {QUALITY_KEYS.map((key) => (
            <li key={key} className="text-sm text-slate-800">
              {view.quality[key] ? '✓' : '○'} {QUALITY_LABELS[key]}
            </li>
          ))}
        </ul>
        {missingKeys.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            {hints
              .filter((item) => item.quality_key != null && missingKeys.includes(item.quality_key))
              .map((item) => (
                <Hint key={item.id} hint={item} onOpen={opened} />
              ))}
          </div>
        )}
      </Card>

      <Card>
        <p className="text-sm font-semibold text-slate-900">Что должно получиться</p>
        <p className="mt-1 text-sm text-slate-700">{task.kpi_wording}</p>
        <Row
          label={`${task.kpi.metric}, ${task.kpi.unit}`}
          value={task.kpi.baseline != null && task.kpi.target != null ? `${num(task.kpi.baseline)} → ${num(task.kpi.target)}` : 'не замеряли'}
          field="kpi_baseline"
          payload={payload}
          onEdit={edit}
        />
        <p className="mt-1 text-xs text-slate-500">Откуда берётся цифра: {task.kpi.data_source}</p>
        <p className="mt-1 text-xs text-slate-500">Обычный результат такого решения: {view.solution.result.toLowerCase()}.</p>
      </Card>

      <Card>
        <p className="text-sm text-slate-600">Проблема обходится компании в месяц</p>
        <p className="mt-1 text-3xl font-semibold text-slate-900">
          {potential.loss_month_rub != null ? `около ${rub(potential.loss_month_rub)}` : 'цифр пока нет'}
        </p>
        <div className="mt-3">
          <Row label="Прямые потери: брак, простои, упущенные заказы" value={potential.direct_loss_month_rub != null ? `${rub(potential.direct_loss_month_rub)} в мес.` : 'не названы'} field="error_cost_month_rub" payload={payload} onEdit={edit} />
          <Row label="Стоимость занятого времени" value={potential.time_cost_month_rub != null ? `${rub(potential.time_cost_month_rub)} в мес.` : 'нет часов'} />
          <Row label="Часы в неделю" value={num(task.facts.hours_per_week)} field="hours_per_week" payload={payload} onEdit={edit} />
          <Row label="Стоимость часа, ₽" value={task.facts.hourly_cost_rub != null ? num(task.facts.hourly_cost_rub) : '450, допущение'} field="hourly_cost_rub" payload={payload} onEdit={edit} />
        </div>
        <details className="mt-2 text-sm text-slate-700">
          <summary className="cursor-pointer font-medium text-slate-800">Как посчитано</summary>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
            {potential.assumptions.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
        {lossesHint && (
          <div className="mt-2">
            <Hint hint={lossesHint} onOpen={opened} />
          </div>
        )}
      </Card>

      <Card>
        <p className="text-sm font-semibold text-slate-900">Бюджет, срок и данные</p>
        <Row label="Ваш бюджет, ₽" value={task.facts.budget_rub != null ? `до ${rub(task.facts.budget_rub)}` : 'не назван'} field="budget_rub" payload={payload} onEdit={edit} />
        <Row label="Срок, недель" value={task.facts.deadline_weeks != null ? num(task.facts.deadline_weeks) : 'не назван'} field="deadline_weeks" payload={payload} onEdit={edit} />
        <Row label="Системы с данными" value={task.facts.systems.length > 0 ? task.facts.systems.join(', ') : 'не названы'} />
        <p className="mt-2 text-xs text-slate-500">{view.budget_text}</p>
        <p className="mt-1 text-xs text-slate-500">
          Обычный срок таких проектов: от {view.solution.duration_weeks.min} до {view.solution.duration_weeks.max} недель. Цену и срок назовёт исполнитель в своём предложении,
          договор вы заключаете с ним напрямую.
        </p>
      </Card>

      {payload.frozen && (
        <Card tone="info">
          <p className="text-sm text-slate-800">
            ТЗ уже у исполнителя, поэтому числа заморожены: отклик и итог считаются по тому, что он видел. Чтобы поправить ТЗ, отзовите заявку.
          </p>
        </Card>
      )}
      {view.verdict === 'ready' && (
        <ButtonLink href={`/t/${task.id}/matches`}>{payload.frozen ? 'К исполнителям и заявкам' : 'Показать проверенных исполнителей'}</ButtonLink>
      )}
      {view.verdict === 'it_diagnostics' && (
        <Button
          onClick={() => {
            void track('it_diagnostics_requested', task.industry_id);
            setNote('Запись принята. Эксперт Ассоциации получит это описание до разговора. В бою это заявка на сайте Ассоциации с вашим ТЗ во вложении, в прототипе запись имитируется.');
          }}
        >
          Записаться на консультацию Ассоциации
        </Button>
      )}
      <Button variant="secondary" onClick={() => copy(briefText(task, view), 'Текст ТЗ скопирован: его можно вставить в письмо или мессенджер.')}>
        Скопировать ТЗ текстом
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          // Файл ТЗ прикладывается к заявке на сайте Ассоциации: в её форме есть поле для вложения
          const url = URL.createObjectURL(new Blob([briefText(task, view)], { type: 'text/plain;charset=utf-8' }));
          const link = document.createElement('a');
          link.href = url;
          link.download = `TZ-${task.id.slice(0, 8)}.txt`;
          link.click();
          URL.revokeObjectURL(url);
          setNote('Файл ТЗ скачан. Его можно приложить к заявке на сайте Ассоциации или отправить своему подрядчику.');
        }}
      >
        Скачать ТЗ файлом
      </Button>
      <Button
        variant="secondary"
        onClick={() => copy(window.location.href, 'Ссылка скопирована. Перешлите её сотруднику, который знает цифры, или тому, кто согласует бюджет.')}
      >
        {view.verdict === 'ready' ? 'Скопировать ссылку на ТЗ' : 'Переслать сотруднику, чтобы дописал цифры'}
      </Button>

      {ownDraft && (
        <button type="button" onClick={reopen} className="text-center text-sm text-accent underline">
          Изменить последний ответ
        </button>
      )}

      {note && (
        <Card tone="info">
          <p className="text-sm whitespace-pre-line text-slate-800">{note}</p>
        </Card>
      )}
      <ErrorNote message={error} />
    </Shell>
  );
}
