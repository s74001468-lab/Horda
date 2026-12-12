'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Button, ButtonLink, Card, ErrorNote, Shell } from '@/components/ui';
import type { DiagnosticFacts, Industry, Solution } from '@/contracts';
import { emptyFacts } from '@/core/diagnostic';
import { DIAG_KEY, api, rub, track } from '@/lib/client';
import { writeStored } from '@/lib/use-stored';

/**
 * Каталог решений в двух вариантах: это экран до и контроль для замера на хакатоне.
 * /catalog?v=form   карточки с формой заявки, как на обычном маркетплейсе
 * /catalog?v=route  те же карточки с кнопкой, которая ведёт в Маршрут: описать задачу и получить ТЗ с подбором
 * /catalog?v=pick   выбор задачи руками: сюда ведут экран Не понял и ссылка Это не моя задача. В замер не идёт
 * Обе ссылки раздаются людям не из команды. Журнал событий считает, сколько оставили заявку и сколько отправили ТЗ исполнителю.
 */

/** Поля, которые не зависят от типа задачи: при смене типа слова и числа заказчика не теряются */
const CARRIED = ['hours_per_week', 'people', 'hourly_cost_rub', 'error_cost_month_rub', 'budget_rub', 'deadline_weeks'] as const;

function Catalog() {
  const params = useSearchParams();
  const router = useRouter();
  const mode = params.get('v');
  const variant = mode === 'route' ? 'route' : mode === 'pick' ? 'pick' : 'form';
  const channel = params.get('channel');
  const industryParam = params.get('industry');
  const solutionParam = params.get('solution');
  const [showAll, setShowAll] = useState(false);
  const [solutions, setSolutions] = useState<Solution[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Выбор задачи руками это шаг внутри пути, а не вход: метку входа он не ставит и в сравнение двух каталогов не идёт
    if (variant !== 'pick') {
      const body: Record<string, unknown> = { entry: variant === 'route' ? 'catalog_route' : 'catalog_form', visit: true };
      if (channel) body.channel = channel;
      api('/api/session', { body }).catch(() => undefined);
    }
    api<{ solutions: Solution[]; industries: Industry[] }>('/api/catalog')
      .then((data) => {
        setSolutions(data.solutions);
        setIndustries(data.industries);
      })
      .catch(() => setError('Каталог не загрузился. Обновите страницу'));
  }, [variant, channel]);

  /** Заказчик сам выбрал тип задачи: вопросы пойдут по нему, слова и числа из уже набранной фразы сохраняются */
  const pick = (solution: Solution) => {
    let previous: { facts?: DiagnosticFacts; industry_id?: string } | null = null;
    try {
      previous = JSON.parse(sessionStorage.getItem(DIAG_KEY) ?? 'null');
    } catch {
      previous = null;
    }
    const facts = emptyFacts(solution.title, solution.pain, [solution.id]);
    const old = previous?.facts;
    // Фраза, которую разбор не понял, всё равно идёт в ТЗ: исполнитель прочтёт слова заказчика. Сервер закроет в ней личные данные
    facts.source_phrase = (old?.source_phrase || sessionStorage.getItem('marshrut.phrase') || '').slice(0, 1000);
    if (old) {
      if (old.process) facts.process = old.process;
      for (const field of CARRIED) {
        const source = old.sources?.[field];
        if (old[field] == null || !source) continue;
        facts[field] = old[field];
        facts.sources[field] = source;
      }
    }
    const known = (id: string | null | undefined) => (id && industries.some((item) => item.id === id) ? id : null);
    const industryId = known(industryParam) ?? known(previous?.industry_id) ?? solution.industries[0] ?? industries[0]?.id;
    writeStored(DIAG_KEY, JSON.stringify({ facts, solution, industry_id: industryId, provider: 'catalog', ms: 0, hidden: 0 }));
    router.push('/d');
  };

  // Страница-ответ ведёт сюда с готовой задачей: вопросы начинаются сразу, без выбора из списка
  useEffect(() => {
    if (variant !== 'pick' || !solutionParam) return;
    const wanted = solutions.find((item) => item.id === solutionParam);
    if (wanted && industries.length > 0) pick(wanted);
    // pick читает только то, что уже лежит в зависимостях
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant, solutionParam, solutions, industries]);

  const industry = industries.find((item) => item.id === industryParam) ?? null;
  // Сначала задачи отрасли заказчика, затем общие для любого бизнеса. Остальные открываются ссылкой
  const fits = (solution: Solution) => (industry && solution.industries.includes(industry.id) ? 2 : solution.industries.length === 0 ? 1 : 0);
  // Внутри отрасли первыми идут задачи, которые встречаются только в ней: заводу сначала брак и простои, потом общий учёт
  const breadth = (solution: Solution) => solution.industries.length || 99;
  const ordered = variant === 'pick' && industry ? [...solutions].sort((a, b) => fits(b) - fits(a) || breadth(a) - breadth(b)) : solutions;
  const visible = variant === 'pick' && industry && !showAll ? ordered.filter((solution) => fits(solution) > 0) : ordered;

  return (
    <Shell>
      <div>
        <h1 className="text-2xl font-semibold leading-tight text-slate-900">
          {variant === 'pick'
            ? industry
              ? `Что можно автоматизировать: ${industry.name.toLowerCase()}`
              : 'Выберите задачу, которая ближе к вашей'
            : 'Каталог решений для бизнеса'}
        </h1>
        <p className="mt-2 text-base text-slate-600">
          {variant === 'pick'
            ? 'У каждой задачи показано, что болит, что получится и какой эффект типичен. Нажмите на свою: зададим вопросы, посчитаем эффект для вашей компании и соберём ТЗ.'
            : 'Готовые решения ИТ-компаний края. Выберите подходящее.'}
        </p>
      </div>
      <ErrorNote message={error} />
      {visible.map((solution) => (
        <Card key={solution.id}>
          <h2 className="text-lg font-semibold text-slate-900">{solution.title}</h2>
          {variant === 'pick' && <p className="mt-1 text-sm text-slate-600">Что болит: {solution.pain.charAt(0).toLowerCase() + solution.pain.slice(1)}.</p>}
          <p className="mt-1 text-sm text-slate-700">{solution.result}</p>
          {variant === 'pick' && (
            <p className="mt-2 text-sm font-medium text-slate-900">
              Типичный эффект: {solution.kpi.metric.charAt(0).toLowerCase() + solution.kpi.metric.slice(1)} {solution.kpi.direction === 'decrease' ? 'ниже' : 'выше'} на{' '}
              {solution.kpi.target_change_pct}%
            </p>
          )}
          <p className="mt-2 text-sm text-slate-600">
            {variant === 'form' ? '' : 'Ориентир: '}
            {variant === 'form' ? 'От' : 'от'} {rub(solution.price_range_rub.min)}, от {solution.duration_weeks.min} недель
            {variant === 'form' ? '' : '. Цену назовёт исполнитель'}
          </p>
          <div className="mt-3">
            {variant === 'pick' ? (
              <Button onClick={() => pick(solution)}>Посчитать эффект и собрать ТЗ</Button>
            ) : variant === 'route' ? (
              <ButtonLink href="/?entry=catalog_route">Описать мою задачу и подобрать исполнителя</ButtonLink>
            ) : sent.includes(solution.id) ? (
              <p className="text-sm font-medium text-emerald-800">Заявка принята. Менеджер свяжется с вами.</p>
            ) : openId === solution.id ? (
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void track('request_submitted');
                  setSent((current) => [...current, solution.id]);
                }}
              >
                <label className="text-sm text-slate-700" htmlFor={`need-${solution.id}`}>
                  Опишите задачу и требования к решению
                </label>
                <textarea id={`need-${solution.id}`} rows={3} required className="rounded-xl border border-slate-300 px-3 py-2 text-base" />
                <p className="text-xs text-slate-500">В прототипе контакты не собираются: заявка только считается.</p>
                <Button type="submit">Отправить заявку</Button>
              </form>
            ) : (
              <Button variant="secondary" onClick={() => setOpenId(solution.id)}>
                Оставить заявку
              </Button>
            )}
          </div>
        </Card>
      ))}
      {variant === 'pick' && industry && !showAll && visible.length < solutions.length && (
        <button type="button" onClick={() => setShowAll(true)} className="inline-flex min-h-9 items-center justify-center text-sm text-accent underline">
          Показать задачи других отраслей
        </button>
      )}
      {variant === 'pick' && (
        <p className="text-xs text-slate-500">
          Эффект и цены в каталоге прототипа это демонстрационные ориентиры. Своей задачи нет: вернитесь на первый экран и запишитесь на консультацию Ассоциации.
        </p>
      )}
    </Shell>
  );
}

export default function CatalogPage() {
  return (
    <Suspense fallback={<Shell>{null}</Shell>}>
      <Catalog />
    </Suspense>
  );
}
