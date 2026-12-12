import type { MetadataRoute } from 'next';

/** Адрес сайта читается при запросе, а не при сборке: на хостинге он задаётся переменной окружения */
export const dynamic = 'force-dynamic';
import { siteUrl } from '@/lib/answers';
import { seed } from '@/seed';

/** Карта страниц: вход, оглавление задач и страница-ответ на каждую задачу */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return [`${base}/`, `${base}/tasks`, ...seed.solutions.map((solution) => `${base}/tasks/${solution.id}`)].map((url) => ({ url }));
}
