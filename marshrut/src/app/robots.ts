import type { MetadataRoute } from 'next';

/** Адрес сайта читается при запросе, а не при сборке: на хостинге он задаётся переменной окружения */
export const dynamic = 'force-dynamic';
import { siteUrl } from '@/lib/answers';

/**
 * Страницы-ответы открыты поисковикам и ассистентам. ТЗ, заявки и запросы к серверу закрыты:
 * это рабочие документы заказчика, им не место в выдаче.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: ['/', '/tasks'], disallow: ['/t/', '/r/', '/d', '/api/'] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
