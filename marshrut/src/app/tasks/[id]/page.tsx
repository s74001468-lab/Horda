import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ButtonLink, Card, Shell } from '@/components/ui';
import { answerFor } from '@/lib/answers';
import { seed } from '@/seed';

type Props = { params: Promise<{ id: string }> };

/** Страницы собираются при сборке: ассистенты и поисковики получают готовый текст без выполнения скриптов */
export function generateStaticParams() {
  return seed.solutions.map((solution) => ({ id: solution.id }));
}

const find = (id: string) => seed.solutions.find((item) => item.id === id);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const solution = find((await params).id);
  if (!solution) return {};
  const answer = answerFor(solution, seed.industries, seed.performers, seed.passports);
  return { title: answer.question, description: answer.short.slice(0, 300) };
}

export default async function TaskAnswerPage({ params }: Props) {
  const solution = find((await params).id);
  if (!solution) notFound();
  const answer = answerFor(solution, seed.industries, seed.performers, seed.passports);
  // Разметка вопросов и ответов: по ней ассистент находит ответ и ссылается на страницу
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: answer.faq.map((item) => ({ '@type': 'Question', name: item.q, acceptedAnswer: { '@type': 'Answer', text: item.a } })),
  };
  return (
    <Shell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <div>
        <h1 className="text-2xl font-semibold leading-tight text-slate-900">{answer.question}</h1>
        <p className="mt-2 text-base text-slate-700">{answer.short}</p>
        <p className="mt-2 text-sm text-slate-500">Отрасли: {answer.industries}.</p>
      </div>
      <ButtonLink href={`/catalog?v=pick&solution=${solution.id}`}>Посчитать эффект для моей компании</ButtonLink>
      {answer.faq.map((item) => (
        <Card key={item.q}>
          <h2 className="text-base font-semibold text-slate-900">{item.q}</h2>
          <p className="mt-1 text-sm text-slate-700">{item.a}</p>
        </Card>
      ))}
      <p className="text-xs text-slate-500">
        Прототип хакатона: эффект, цены и исполнители демонстрационные. Под эту задачу в прототипе {answer.performers} проверенных исполнителей и {answer.cases} внедрений с
        подтверждённым результатом.
      </p>
      <ButtonLink href="/tasks" variant="secondary">
        Все задачи, которые закрывает ИИ
      </ButtonLink>
    </Shell>
  );
}
