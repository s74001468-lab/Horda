'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { FieldSource, Hint as HintData } from '@/contracts';
import { clearStored } from '@/lib/use-stored';

/**
 * Набор компонентов прототипа: один акцентный цвет, один шрифт, вёрстка от 360 px.
 * Новые экраны собираются из этих деталей, сторонняя библиотека компонентов не подключается.
 */

/** Шаги пути заказчика. Полоса стоит на каждом экране и показывает, где человек сейчас */
export const PATH_STEPS = ['Задача', 'Вопросы', 'ТЗ', 'Подбор', 'Отклик', 'Итог'] as const;

export function StepBar({ current }: { current: number }) {
  return (
    <ol className="flex gap-1" aria-label="Шаги пути">
      {PATH_STEPS.map((label, index) => (
        <li key={label} className="min-w-0 flex-1">
          <div className={`h-1.5 rounded-full ${index <= current ? 'bg-accent' : 'bg-slate-200'}`} />
          <span
            className={`mt-1 block truncate text-[11px] ${index === current ? 'font-semibold text-slate-900' : 'text-slate-400'}`}
            aria-current={index === current ? 'step' : undefined}
          >
            {label}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Shell({ step, children }: { step?: number; children: ReactNode }) {
  const router = useRouter();
  const [confirmReset, setConfirmReset] = useState(false);
  /** Сброс своей сессии: ТЗ и заявки этого посетителя. Журнал событий, чужие данные и сид не трогает. Срабатывает со второго касания */
  const resetDemo = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    await fetch('/api/reset', { method: 'POST' }).catch(() => undefined);
    clearStored();
    router.push('/');
  };
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 pb-10 pt-4">
      <header className="flex items-center justify-between">
        <Link href="/" className="text-lg font-semibold tracking-tight text-slate-900">
          Маршрут
        </Link>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">демо-режим</span>
      </header>
      {step != null && <StepBar current={step} />}
      {children}
      <footer className="mt-auto pt-6 text-center">
        <button type="button" onClick={resetDemo} className="text-xs text-slate-500 underline">
          {confirmReset ? 'Стереть мои ТЗ и заявки? Нажмите ещё раз' : 'Начать заново: стереть мои демо-данные'}
        </button>
      </footer>
    </div>
  );
}


type Variant = 'primary' | 'secondary' | 'option';
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant };

const BUTTON_BASE = 'min-h-12 w-full rounded-xl px-4 py-3 text-base font-medium transition disabled:cursor-not-allowed';
const BUTTON_STYLES: Record<Variant, string> = {
  primary: 'bg-accent text-white hover:opacity-90 disabled:bg-slate-300',
  secondary: 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 disabled:text-slate-400',
  option: 'border border-slate-300 bg-white text-left text-slate-900 hover:border-accent aria-pressed:border-accent aria-pressed:bg-blue-50',
};

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return <button {...props} className={`${BUTTON_BASE} ${BUTTON_STYLES[variant]} ${className}`} />;
}

/** Переход на другой экран в виде кнопки. Кнопку внутрь ссылки не вкладываем */
export function ButtonLink({ href, variant = 'primary', children }: { href: string; variant?: Variant; children: ReactNode }) {
  return (
    <Link href={href} className={`${BUTTON_BASE} ${BUTTON_STYLES[variant]} block text-center`}>
      {children}
    </Link>
  );
}

export function Card({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'good' | 'warn' | 'info' }) {
  const styles = {
    plain: 'border-slate-200 bg-white',
    good: 'border-emerald-200 bg-emerald-50',
    warn: 'border-amber-200 bg-amber-50',
    info: 'border-blue-200 bg-blue-50',
  }[tone];
  return <section className={`rounded-2xl border p-4 ${styles}`}>{children}</section>;
}

const SOURCE_LABELS: Record<FieldSource['source'], string> = {
  answer: 'ваш ответ',
  phrase: 'из вашей фразы',
  assumption: 'допущение',
  edited: 'правка',
};

/** Откуда взялось число: рядом с каждой цифрой ТЗ */
export function SourceBadge({ source }: { source?: FieldSource }) {
  if (!source) return null;
  const tone = source.source === 'assumption' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700';
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${tone}`} title={source.evidence}>
      {SOURCE_LABELS[source.source]}: {source.evidence}
    </span>
  );
}

/**
 * Кто ответил: живая модель, кэш или шаблон. Пометка честная, типовой текст не выдаётся за ответ модели.
 * kind parse стоит у разбора фразы, kind text у текстов ТЗ и отклика.
 */
export function ProviderBadge({ provider, ms, kind = 'parse' }: { provider: string; ms?: number; kind?: 'parse' | 'text' }) {
  const text =
    provider === 'catalog'
      ? 'Задача выбрана из каталога'
      : provider === 'template'
      ? kind === 'parse'
        ? 'Модель недоступна: фраза разобрана по словарю'
        : 'Типовой текст: составлен по шаблону без модели'
      : provider === 'cache'
        ? 'Ответ из кэша: такая фраза уже разбиралась'
        : `${kind === 'parse' ? 'Фразу разобрала' : 'Текст написала'} модель ${provider}${ms != null ? ` за ${(ms / 1000).toFixed(1).replace('.', ',')} с` : ''}`;
  return <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{text}</span>;
}

/** Раскрывающаяся подсказка: обучение внутри экрана, без всплывающих окон */
export function Hint({ hint, onOpen }: { hint: HintData; onOpen?: () => void }) {
  return (
    <details
      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
      onToggle={(event) => {
        if ((event.currentTarget as HTMLDetailsElement).open) onOpen?.();
      }}
    >
      <summary className="cursor-pointer font-medium text-slate-800">{hint.title}</summary>
      <p className="mt-2 text-slate-700">{hint.body}</p>
      <p className="mt-2 font-medium text-slate-900">Что сделать: {hint.action}</p>
    </details>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
      {message}
    </p>
  );
}
