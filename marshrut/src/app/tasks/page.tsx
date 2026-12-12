import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, Shell } from '@/components/ui';
import { seed } from '@/seed';

export const metadata: Metadata = {
  title: 'Какие задачи бизнеса закрывает ИИ: эффект, цена и проверенные исполнители',
  description: 'Одиннадцать типовых задач малого и среднего бизнеса Краснодарского края: что даёт внедрение, сколько стоит и кому его поручить',
};

/** Оглавление страниц-ответов: отсюда ассистенты и поисковики доходят до каждой задачи */
export default function TasksIndexPage() {
  return (
    <Shell>
      <div>
        <h1 className="text-2xl font-semibold leading-tight text-slate-900">Какие задачи бизнеса закрывает ИИ</h1>
        <p className="mt-2 text-base text-slate-600">По каждой задаче: что болит, какой эффект типичен, сколько стоит проект и как проверить результат.</p>
      </div>
      {seed.solutions.map((solution) => (
        <Card key={solution.id}>
          <Link href={`/tasks/${solution.id}`} className="text-base font-semibold text-accent underline">
            {solution.title}
          </Link>
          <p className="mt-1 text-sm text-slate-700">{solution.result}</p>
        </Card>
      ))}
    </Shell>
  );
}
