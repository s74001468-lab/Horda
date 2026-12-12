'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { Button, Card, ErrorNote, ProviderBadge, Shell } from '@/components/ui';
import { OUTCOME_LABELS, type OfferText, type Passport, type Request, type RequestAction, type TaskCard } from '@/contracts';
import { api, num, rub } from '@/lib/client';
import type { CardView, EffectView } from '@/services/task';

/**
 * Шаги 4 и 5: заявка. Один экран на две стороны, роль переключается кнопкой: регистрации в прототипе нет.
 * Исполнитель видит разжёванное ТЗ с оценкой полноты и отвечает предложением: цена, срок, подход.
 * Заказчик принимает предложение, стороны получают контакты и заключают договор напрямую. Денег на площадке нет.
 * После работы заказчик подтверждает итог: результат с цифрой попадает в портфолио исполнителя.
 */

interface Payload {
  request: Request;
  state_label: string;
  task: TaskCard;
  view: CardView;
  performer: { id: string; name: string; about: string; stack: string[]; reliability: string[]; reputation_line: string };
  offer_template: OfferText;
  /** Цель, по которой посчитается итог: из отклика исполнителя, пока его нет, из ТЗ */
  agreed_target: number | null;
  /** ИНН заказчика прошёл проверку контрольных цифр */
  customer_inn_valid: boolean;
  /** Эффект и окупаемость по цене и цели из предложения */
  offer_effect: EffectView | null;
  /** Эффект по цифре, которую заказчик вписал после работ */
  fact_effect: EffectView | null;
  actions: { customer: RequestAction[]; performer: RequestAction[] };
}

type OutcomeChoice = 'full' | 'partial' | 'missed';
const OUTCOME_CHOICES: OutcomeChoice[] = ['full', 'partial', 'missed'];

type Side = 'customer' | 'performer';

function RequestScreen() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const [side, setSide] = useState<Side>(params.get('as') === 'performer' ? 'performer' : 'customer');
  const [payload, setPayload] = useState<Payload | null>(null);
  const [passport, setPassport] = useState<Passport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [price, setPrice] = useState('');
  const [weeks, setWeeks] = useState('');
  const [text, setText] = useState<OfferText | null>(null);
  const [draftedBy, setDraftedBy] = useState('template');
  const [fact, setFact] = useState('');
  const [target, setTarget] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<OutcomeChoice | null>(null);

  const load = useCallback(
    () =>
      api<Payload>(`/api/requests/${id}`)
        .then((data) => {
          setPayload(data);
          setText((current) => current ?? data.offer_template);
        })
        .catch((cause: Error) => setError(cause.message)),
    [id],
  );

  useEffect(() => {
    void load();
    // Заказчик и исполнитель сидят за разными экранами: страница сама подхватывает действие второй стороны
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 4000);
    return () => clearInterval(timer);
  }, [load]);

  const act = async (action: RequestAction, body: Record<string, unknown> = {}) => {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ passport: Passport | null }>(`/api/requests/${id}`, { body: { action, actor: side, ...body } });
      if (result.passport) setPassport(result.passport);
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const draft = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ text: OfferText; drafted_by: string }>(`/api/requests/${id}/draft`, { method: 'POST' });
      setText(result.text);
      setDraftedBy(result.drafted_by);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (error && !payload) {
    return (
      <Shell step={4}>
        <ErrorNote message={error} />
        <Link href="/" className="text-accent underline">
          Начать заново
        </Link>
      </Shell>
    );
  }
  if (!payload || !text) return <Shell step={4}>{null}</Shell>;

  const { request, task, view, performer } = payload;
  const can = (action: RequestAction) => payload.actions[side].includes(action);
  const number = (value: string) => Number(value.replace(/\s/g, '').replace(',', '.'));
  const offer = request.offer;
  const agreed = payload.agreed_target;
  const measurable = task.kpi.baseline != null && agreed != null;
  const targetText = target ?? (task.kpi.target != null ? String(task.kpi.target).replace('.', ',') : '');
  // Название типа из каталога словами заказчика не считается
  const rawWords = task.facts.source_phrase || task.facts.process;
  const words = rawWords && rawWords !== view.solution.title ? rawWords : null;

  const sendOffer = () => {
    const ownTarget = targetText.trim() === '' ? null : number(targetText);
    if (ownTarget != null && !(Number.isFinite(ownTarget) && ownTarget >= 0)) {
      setError('Цель по показателю нужна числом, например 2 или 1,5');
      return;
    }
    void act('offer', {
      offer: { price_rub: Math.round(number(price)), weeks: Math.round(number(weeks)), kpi_target: task.kpi.baseline != null ? ownTarget : null, ...text, drafted_by: draftedBy },
    });
  };

  /** Итог: цифра, если у ТЗ есть показатель и цель, иначе оценка заказчика одной из трёх кнопок. Слова вместо числа не уходят */
  const complete = () => {
    const raw = fact.trim();
    if (measurable && raw !== '') {
      const value = number(raw.replace(/[%а-яёa-z\s.]+$/i, ''));
      if (!Number.isFinite(value) || value < 0) {
        setError('Введите число цифрами, например 2 или 1,5');
        return;
      }
      void act('complete', { result: { kpi_fact: value, note: null } });
      return;
    }
    if (!outcome) {
      setError(measurable ? 'Впишите значение показателя или выберите оценку результата' : 'Выберите оценку результата');
      return;
    }
    void act('complete', { result: { kpi_fact: null, outcome, note: null } });
  };

  return (
    <Shell step={request.state === 'done' ? 5 : 4}>
      <div>
        <p className="text-xs text-slate-500">Заявка · {payload.state_label}</p>
        <h1 className="mt-1 text-2xl font-semibold leading-tight text-slate-900">{task.title}</h1>
        <p className="mt-1 text-sm text-slate-600">Исполнитель: {performer.name}</p>
      </div>

      <div className="flex gap-2" role="group" aria-label="Чьими глазами смотреть">
        {(['customer', 'performer'] as Side[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={side === key}
            onClick={() => setSide(key)}
            className="min-h-11 flex-1 rounded-full border border-slate-300 px-3 text-sm font-medium text-slate-700 aria-pressed:border-accent aria-pressed:bg-blue-50 aria-pressed:text-slate-900"
          >
            {key === 'customer' ? 'Я заказчик' : 'Я исполнитель'}
          </button>
        ))}
      </div>

      {side === 'performer' && (
        <>
          <Card>
            <p className="text-sm font-semibold text-slate-900">ТЗ заказчика · проверка {view.quality_score} из 6</p>
            <p className="mt-1 text-sm text-slate-700">{task.summary}</p>
            <ul className="mt-2 flex flex-col gap-1 text-sm text-slate-800">
              {words && <li>Словами заказчика: {words}</li>}
            <li>Цель: {task.kpi_wording}</li>
              <li>Откуда берётся цифра: {task.kpi.data_source}</li>
              <li>Системы: {task.facts.systems.length > 0 ? task.facts.systems.join(', ') : 'не названы'}</li>
              <li>Бюджет: {task.facts.budget_rub != null ? `до ${rub(task.facts.budget_rub)}` : 'не назван'}</li>
              <li>Срок: {task.facts.deadline_weeks != null ? `${num(task.facts.deadline_weeks)} нед.` : 'не назван'}</li>
              {view.potential.loss_month_rub != null && <li>Цена проблемы для заказчика: около {rub(view.potential.loss_month_rub)} в месяц</li>}
            </ul>
            {view.missing.length > 0 && (
              <p className="mt-2 text-xs text-slate-500">В ТЗ не хватает: {view.missing.map((item) => item.label.toLowerCase()).join('; ')}.</p>
            )}
            <Link href={`/t/${task.id}`} className="mt-2 inline-block text-sm text-accent underline">
              Открыть ТЗ целиком
            </Link>
          </Card>

          <Card tone="info">
            <p className="text-sm font-semibold text-slate-900">Проверка заказчика</p>
            <p className="mt-1 text-sm text-slate-800">
              {task.company_label ?? 'Заказчик не представился'}.{' '}
              {payload.customer_inn_valid ? 'ИНН прошёл проверку контрольных цифр: номер настоящий по формату.' : 'ИНН заказчик не указал.'} В бою по ИНН здесь результат
              проверки по тем же реестрам, что у исполнителя: действует ли юрлицо, нет ли долгов у приставов и банкротства. В прототипе эта часть имитируется.
            </p>
          </Card>

          {can('offer') ? (
            <Card>
              <p className="text-sm font-semibold text-slate-900">Ваше предложение</p>
              <p className="mt-1 text-xs text-slate-500">Цену и срок называете вы. Текст можно взять из черновика и поправить.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="text-sm text-slate-700">
                  Цена, ₽
                  <input inputMode="numeric" value={price} onChange={(event) => setPrice(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-base" />
                </label>
                <label className="text-sm text-slate-700">
                  Срок, недель
                  <input inputMode="numeric" value={weeks} onChange={(event) => setWeeks(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-base" />
                </label>
              </div>
              {task.kpi.baseline != null && task.kpi.target != null && (
                <label className="mt-3 block text-sm text-slate-700">
                  Берусь за цель: {task.kpi.metric.toLowerCase()}, {task.kpi.unit}. Сейчас {num(task.kpi.baseline)}, в ТЗ цель {num(task.kpi.target)}
                  <input inputMode="decimal" value={targetText} onChange={(event) => setTarget(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-base" />
                  <span className="mt-1 block text-xs text-slate-500">По этой цели посчитается итог в вашем портфолио. Можно назвать свою.</span>
                </label>
              )}
              <label className="mt-3 block text-sm text-slate-700">
                Как решим задачу
                <textarea rows={3} value={text.summary} onChange={(event) => setText({ ...text, summary: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
              </label>
              <label className="mt-2 block text-sm text-slate-700">
                Что нужно от заказчика и вопросы к ТЗ
                <textarea rows={3} value={text.needs_from_client} onChange={(event) => setText({ ...text, needs_from_client: event.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
              </label>
              <label className="mt-2 block text-sm text-slate-700">
                На чём сделаем
                <input value={text.tech_line} onChange={(event) => setText({ ...text, tech_line: event.target.value })} className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-base" />
              </label>
              <div className="mt-2">
                <ProviderBadge provider={draftedBy} kind="text" />
              </div>
              <div className="mt-3 flex flex-col gap-2">
                <Button variant="secondary" onClick={draft} disabled={busy}>
                  Черновик текста от модели
                </Button>
                <Button
                  disabled={busy || !(number(price) > 0) || !(number(weeks) > 0) || text.summary.trim().length < 5}
                  onClick={sendOffer}
                >
                  Отправить предложение заказчику
                </Button>
                <Button variant="secondary" onClick={() => act('decline')} disabled={busy}>
                  Отказаться от заявки
                </Button>
              </div>
            </Card>
          ) : (
            offer && (
              <Card>
                <p className="text-sm font-semibold text-slate-900">Вы предложили: {rub(offer.price_rub)}, {offer.weeks} нед.</p>
                {measurable && (
                  <p className="mt-1 text-sm text-slate-700">
                    Цель: {task.kpi.metric.toLowerCase()} {num(agreed)} {task.kpi.unit}
                  </p>
                )}
                <p className="mt-1 text-sm text-slate-700">{offer.text.summary}</p>
              </Card>
            )
          )}
        </>
      )}

      {side === 'customer' && (
        <>
          {request.state === 'sent' && (
            <Card>
              <p className="text-sm font-semibold text-slate-900">ТЗ у исполнителя</p>
              <p className="mt-1 text-sm text-slate-700">
                Он видит ваше ТЗ, оценку его полноты и отвечает предложением с ценой и сроком. В прототипе исполнителя играете вы сами: переключите роль кнопкой выше.
              </p>
              <div className="mt-3">
                <Button variant="secondary" onClick={() => act('decline')} disabled={busy}>
                  Отозвать заявку
                </Button>
              </div>
            </Card>
          )}
          {offer && (
            <Card tone={request.state === 'offered' ? 'good' : 'plain'}>
              <p className="text-sm font-semibold text-slate-900">Предложение: {rub(offer.price_rub)}, срок {offer.weeks} нед.</p>
              <p className="mt-1 text-sm text-slate-800">{offer.text.summary}</p>
              {measurable && (
                <p className="mt-2 text-sm text-slate-800">
                  Берётся за цель: {task.kpi.metric.toLowerCase()} {num(agreed)} {task.kpi.unit}
                  {task.kpi.target != null && agreed !== task.kpi.target ? `, в ТЗ было ${num(task.kpi.target)}` : ''}. По ней посчитается итог.
                </p>
              )}
              {payload.offer_effect?.month_rub != null && (
                <p className="mt-2 text-sm font-medium text-slate-900">
                  Что это даёт: до {rub(payload.offer_effect.month_rub)} в месяц
                  {payload.offer_effect.payback_months != null ? `, вложения вернутся примерно за ${num(payload.offer_effect.payback_months)} мес.` : ''}
                </p>
              )}
              {offer.text.needs_from_client && <p className="mt-2 text-sm text-slate-700">Нужно от вас: {offer.text.needs_from_client}</p>}
              {offer.text.tech_line && <p className="mt-1 text-xs text-slate-500">На чём: {offer.text.tech_line}</p>}
              <p className="mt-2 text-xs text-slate-500">
                {view.budget_fit === 'unknown' || task.facts.budget_rub == null
                  ? 'Бюджет в ТЗ не назван.'
                  : offer.price_rub <= task.facts.budget_rub
                    ? 'Цена укладывается в ваш бюджет.'
                    : 'Цена выше вашего бюджета: обсудите объём с исполнителем.'}{' '}
                {performer.reputation_line}.
              </p>
            </Card>
          )}
          {can('accept') && (
            <div className="flex flex-col gap-2">
              <Button onClick={() => act('accept')} disabled={busy}>
                Принять предложение
              </Button>
              <Button variant="secondary" onClick={() => act('decline')} disabled={busy}>
                Отказать
              </Button>
            </div>
          )}
          {request.state === 'accepted' && (
            <Card tone="info">
              <p className="text-sm font-semibold text-slate-900">Контакты открыты</p>
              <p className="mt-1 text-sm text-slate-800">
                В бою стороны получают контакты друг друга. Договор вы заключаете с исполнителем напрямую, деньги через площадку не идут. В прототипе обмен контактами
                имитируется.
              </p>
              <p className="mt-3 text-sm font-semibold text-slate-900">Когда работа сдана, подтвердите итог</p>
              {measurable && (
                <label className="mt-2 block text-sm text-slate-700">
                  {task.kpi.metric} после работ, {task.kpi.unit}. Было {num(task.kpi.baseline)}, цель по предложению {num(agreed)}
                  <input inputMode="decimal" value={fact} onChange={(event) => setFact(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 text-base" />
                </label>
              )}
              {(!measurable || fact.trim() === '') && (
                <div className="mt-3">
                  <p className="text-sm text-slate-700">{measurable ? 'Нет цифры: оцените результат сами' : 'У ТЗ нет показателя с цифрой: оцените результат сами'}</p>
                  <div className="mt-2 flex flex-col gap-2" role="group" aria-label="Оценка результата">
                    {OUTCOME_CHOICES.map((key) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={outcome === key}
                        onClick={() => setOutcome(key)}
                        className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm text-slate-800 aria-pressed:border-accent aria-pressed:bg-blue-50"
                      >
                        {OUTCOME_LABELS[key]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="mt-3">
                <Button disabled={busy} onClick={complete}>
                  Подтвердить итог
                </Button>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Итог с цифрой попадает в портфолио исполнителя, исход по цифре считает площадка. Оценка без цифры в портфолио не идёт.
              </p>
            </Card>
          )}
          {request.state === 'done' && request.result && (
            <Card tone="good">
              <p className="text-sm font-semibold text-slate-900">
                {request.result.kpi_fact != null ? 'Итог подтверждён' : 'Итог без цифры, оценка заказчика'}: {OUTCOME_LABELS[request.result.outcome].toLowerCase()}
              </p>
              {payload.fact_effect?.month_rub != null && (
                <p className="mt-1 text-sm font-medium text-slate-900">
                  По вашей цифре эффект около {rub(payload.fact_effect.month_rub)} в месяц
                  {payload.fact_effect.payback_months != null ? `, вложения возвращаются примерно за ${num(payload.fact_effect.payback_months)} мес.` : ''}
                </p>
              )}
              <p className="mt-1 text-sm text-slate-800">
                {passport || request.result.kpi_fact != null
                  ? 'Результат с цифрой записан в портфолио исполнителя и уже учтён в его счёте.'
                  : 'Цифры результата нет, поэтому в портфолио исполнителя запись не попала.'}
              </p>
              <Link href={`/t/${task.id}/matches`} className="mt-2 inline-block text-sm text-accent underline">
                Посмотреть, как изменился счёт исполнителя
              </Link>
            </Card>
          )}
          {request.state === 'declined' && (
            <Card tone="warn">
              <p className="text-sm text-slate-800">Заявка закрыта отказом. ТЗ можно отправить другому исполнителю из подбора.</p>
            </Card>
          )}
        </>
      )}

      <ErrorNote message={error} />
      <Link href={`/t/${task.id}/matches`} className="text-center text-sm text-accent underline">
        К подбору исполнителей
      </Link>
    </Shell>
  );
}

export default function RequestPage() {
  return (
    <Suspense fallback={<Shell step={4}>{null}</Shell>}>
      <RequestScreen />
    </Suspense>
  );
}
