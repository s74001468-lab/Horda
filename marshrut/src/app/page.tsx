'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Button, ButtonLink, Card, ErrorNote, Shell } from '@/components/ui';
import type { DiagnosticFacts, Industry, Role, Solution } from '@/contracts';
import { INPUT_LIMITS } from '@/core/mask';
import { DIAG_KEY, api, track } from '@/lib/client';
import { useStored, writeStored } from '@/lib/use-stored';

/** Последняя набранная фраза: возврат с вопросов её не стирает, выбор задачи из каталога берёт её в ТЗ */
const PHRASE_KEY = 'marshrut.phrase';

/**
 * Шаг 0: заказчик описывает задачу. Экран встаёт разделом на сайт Ассоциации.
 * Два входа в одном поле: жалоба своими словами или уже готовая задача. Текст можно надиктовать.
 * Адрес несёт роль, канал и вариант входа: /?role=finance&channel=association&entry=route&mode=ready
 * Регистрации нет. Отрасль любая: агро, производство, торговля, услуги.
 */

type Mode = 'problem' | 'ready';

const MODES: Record<Mode, { chip: string; title: string; text: string; label: string; placeholder: string; button: string }> = {
  problem: {
    chip: 'Опишу проблему',
    title: 'Опишите задачу своими словами: посчитаем эффект, соберём ТЗ и покажем проверенных исполнителей',
    text: 'Можно коряво и без терминов. Несколько вопросов кнопками, и у вас ТЗ на одну страницу с экономическим эффектом и сроком окупаемости. Дальше три исполнителя, которые прошли проверку надёжности.',
    label: 'Что отнимает время или деньги',
    placeholder: 'Например: контролёры на линии пропускают брак, возвраты от сетей растут. Бюджет до 2 млн',
    button: 'Собрать ТЗ',
  },
  ready: {
    chip: 'У меня готовая задача',
    title: 'Вставьте вашу задачу: проверим ТЗ и подберём исполнителей',
    text: 'Если вы уже знаете, что нужно, опишите это одним абзацем. Мы проверим, хватает ли исполнителю данных, спросим только недостающее и сразу покажем подбор.',
    label: 'Ваша задача или готовое ТЗ',
    placeholder: 'Например: нужна речевая аналитика звонков отдела продаж, 6 менеджеров, Битрикс24. Бюджет 300 тысяч, срок 2 месяца',
    button: 'Проверить ТЗ и подобрать',
  },
};

const isRole = (value: string | null): value is Role => value === 'finance' || value === 'operations' || value === 'commercial';

interface ParseResponse {
  understood: boolean;
  facts: DiagnosticFacts | null;
  solution: Solution | null;
  provider: string;
  ms: number;
  hidden: number;
}

/** Диктовка браузера. Типов в стандартной библиотеке нет, поэтому описан только нужный кусок */
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type RecognitionCtor = new () => Recognition;

function Entry() {
  const router = useRouter();
  const params = useSearchParams();
  const queryRole = params.get('role');
  const queryChannel = params.get('channel');
  const queryEntry = params.get('entry');

  const [industries, setIndustries] = useState<Industry[]>([]);
  const [pickedIndustry, setPickedIndustry] = useState<string | null>(null);
  const [pickedMode, setPickedMode] = useState<Mode | null>(null);
  const [phrase, setPhrase] = useState('');
  const [touched, setTouched] = useState(false);
  const savedPhrase = useStored(PHRASE_KEY);
  // Пока человек ничего не набрал, в поле стоит его прошлая фраза
  const shown = touched || phrase ? phrase : (savedPhrase ?? '');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notUnderstood, setNotUnderstood] = useState(false);
  const [consult, setConsult] = useState(false);
  const recognition = useRef<Recognition | null>(null);

  const mode: Mode = pickedMode ?? (params.get('mode') === 'ready' ? 'ready' : 'problem');
  // Отрасль по умолчанию первая в справочнике: сид можно заменить под отрасль партнёра, экран не сломается
  const industryId = pickedIndustry ?? industries[0]?.id ?? '';

  useEffect(() => {
    const body: Record<string, unknown> = { visit: true };
    if (isRole(queryRole)) body.role = queryRole;
    if (queryChannel) body.channel = queryChannel;
    if (queryEntry) body.entry = queryEntry;
    // Неизвестные значения параметров не должны ломать вход: вторая попытка идёт без них
    api('/api/session', { body }).catch(() => api('/api/session', { body: { visit: true } }).catch(() => undefined));
    api<{ industries: Industry[] }>('/api/catalog')
      .then((data) => setIndustries(data.industries))
      .catch(() => setError('Справочник не загрузился. Обновите страницу'));
  }, [queryRole, queryChannel, queryEntry]);

  const submit = async (text: string) => {
    if (text.trim().length < 5) {
      setError('Опишите задачу одной-двумя фразами');
      return;
    }
    setBusy(true);
    setError(null);
    setNotUnderstood(false);
    writeStored(PHRASE_KEY, text);
    try {
      const result = await api<ParseResponse>('/api/diagnostic/parse', { body: { phrase: text, industry_id: industryId } });
      if (!result.understood || !result.facts || !result.solution) {
        setNotUnderstood(true);
        return;
      }
      writeStored(
        DIAG_KEY,
        JSON.stringify({ facts: result.facts, solution: result.solution, industry_id: industryId, provider: result.provider, ms: result.ms, hidden: result.hidden }),
      );
      router.push('/d');
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  /** Диктовка работает там, где браузер её умеет. В остальных выручает микрофон на клавиатуре телефона */
  const dictate = () => {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const scope = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
    const Ctor = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
    if (!Ctor) {
      setError('Этот браузер не умеет диктовку. Нажмите микрофон на клавиатуре телефона или наберите текст');
      return;
    }
    const session = new Ctor();
    session.lang = 'ru-RU';
    session.interimResults = false;
    session.onresult = (event) => {
      const said = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join(' ');
      setPhrase((current) => `${current} ${said}`.trim().slice(0, INPUT_LIMITS.phrase));
    };
    session.onend = () => setListening(false);
    session.onerror = () => {
      setListening(false);
      setError('Диктовка не сработала. Проверьте доступ к микрофону или наберите текст');
    };
    recognition.current = session;
    setError(null);
    setListening(true);
    session.start();
  };

  const copy = MODES[mode];
  const industry = industries.find((item) => item.id === industryId);

  return (
    <Shell step={0}>
      <div>
        <h1 className="text-2xl font-semibold leading-tight text-slate-900">{copy.title}</h1>
        <p className="mt-2 text-base text-slate-600">{copy.text}</p>
      </div>

      <div className="flex gap-2" role="group" aria-label="С чем вы пришли">
        {(Object.keys(MODES) as Mode[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={mode === key}
            onClick={() => setPickedMode(key)}
            className="min-h-11 flex-1 rounded-full border border-slate-300 px-3 text-sm font-medium text-slate-700 aria-pressed:border-accent aria-pressed:bg-blue-50 aria-pressed:text-slate-900"
          >
            {MODES[key].chip}
          </button>
        ))}
      </div>

      <Card>
        <label className="block text-sm font-medium text-slate-800" htmlFor="industry">
          Отрасль
        </label>
        <select
          id="industry"
          value={industryId}
          onChange={(event) => setPickedIndustry(event.target.value)}
          className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
        >
          {industries.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>

        <label className="mt-4 block text-sm font-medium text-slate-800" htmlFor="phrase">
          {copy.label}
        </label>
        <textarea
          id="phrase"
          rows={5}
          maxLength={INPUT_LIMITS.phrase}
          value={shown}
          onChange={(event) => {
            setTouched(true);
            setPhrase(event.target.value);
          }}
          placeholder={copy.placeholder}
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
        />
        <div className="mt-1 flex items-start justify-between gap-3">
          <p className="text-xs text-slate-500">Назовите бюджет и срок, если знаете. Имена, телефоны и реквизиты не нужны.</p>
          <button type="button" onClick={dictate} aria-pressed={listening} className="shrink-0 text-sm font-medium text-accent underline">
            {listening ? 'Остановить' : 'Надиктовать'}
          </button>
        </div>

        <div className="mt-3">
          <Button onClick={() => submit(shown)} disabled={busy || !industryId}>
            {busy ? 'Разбираю текст…' : copy.button}
          </Button>
        </div>
      </Card>

      <ErrorNote message={error} />

      {notUnderstood && (
        <Card tone="warn">
          <p className="text-sm text-slate-800">
            Не понял, о каком процессе речь. Опишите иначе: кто, что делает и что компания на этом теряет. Или выберите задачу из каталога.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            <ButtonLink href={`/catalog?v=pick${industryId ? `&industry=${industryId}` : ''}`} variant="secondary">
              Выбрать задачу из каталога
            </ButtonLink>
            <Button
              variant="secondary"
              onClick={() => {
                void track('it_diagnostics_requested', industryId);
                setConsult(true);
              }}
            >
              Записаться на консультацию Ассоциации
            </Button>
          </div>
          {consult && (
            <p className="mt-2 text-sm text-slate-700">
              Запись принята. Эксперт Ассоциации получит ваше описание до разговора. В прототипе запись имитируется.
            </p>
          )}
        </Card>
      )}

      {industry && (
        <Card tone="info">
          <p className="text-sm font-semibold text-slate-900">Не знаете, с чего начать?</p>
          <p className="mt-1 text-sm text-slate-700">
            Покажем, какие задачи в вашей отрасли уже закрывает ИИ, что это даёт деньгами и временем и сколько стоит.
          </p>
          <div className="mt-3">
            <ButtonLink href={`/catalog?v=pick&industry=${industry.id}`} variant="secondary">
              Что можно автоматизировать: {industry.name.toLowerCase()}
            </ButtonLink>
          </div>
        </Card>
      )}

      {mode === 'problem' && industry && (
        <div>
          <p className="mb-2 text-sm font-medium text-slate-800">Типовые проблемы отрасли</p>
          <div className="flex flex-col gap-2">
            {industry.complaints.map((complaint) => (
              <Button
                key={complaint}
                variant="option"
                disabled={busy}
                onClick={() => {
                  setPhrase(complaint);
                  void submit(complaint);
                }}
              >
                {complaint}
              </Button>
            ))}
          </div>
        </div>
      )}

      <p className="text-xs text-slate-500">
        Прототип хакатона. Исполнители, их проверки и результаты демонстрационные. ТЗ видят только выбранные вами исполнители. Договор стороны заключают напрямую, деньги через площадку не идут.{' '}
        <Link href="/catalog" className="underline">
          Каталог решений
        </Link>
        {' · '}
        <Link href="/tasks" className="underline">
          Задачи, которые закрывает ИИ
        </Link>
      </p>
    </Shell>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<Shell step={0}>{null}</Shell>}>
      <Entry />
    </Suspense>
  );
}
