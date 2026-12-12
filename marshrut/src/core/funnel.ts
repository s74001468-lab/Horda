import {
  FUNNEL_STEPS,
  type Channel,
  type EntryVariant,
  type FunnelEvent,
  type FunnelStep,
  type Role,
} from '../contracts';

/**
 * Воронка из журнала событий. Живые сессии и демонстрационные записи считаются раздельно:
 * origin обязателен в каждом запросе, общей суммы не бывает.
 */

export interface FunnelFilter {
  origin: 'live' | 'seed';
  entry?: EntryVariant;
  channel?: Channel;
  role?: Role;
}

export interface FunnelRow {
  step: FunnelStep;
  sessions: number;
  /** Доля от предыдущего шага, null у первого шага и при нуле на предыдущем */
  from_prev: number | null;
  /** Доля от первого шага */
  from_first: number | null;
}

const share = (part: number, whole: number): number | null =>
  whole === 0 ? null : Math.round((part / whole) * 1000) / 1000;

function pick(events: FunnelEvent[], filter: FunnelFilter): FunnelEvent[] {
  return events.filter(
    (event) =>
      event.origin === filter.origin &&
      (filter.entry == null || event.entry === filter.entry) &&
      (filter.channel == null || event.channel === filter.channel) &&
      (filter.role == null || event.role === filter.role),
  );
}

const sessionsWith = (events: FunnelEvent[], type: FunnelEvent['type']): Set<string> =>
  new Set(events.filter((event) => event.type === type).map((event) => event.session_id));

/** Сколько разных сессий дошло до каждого шага */
export function buildFunnel(events: FunnelEvent[], filter: FunnelFilter): FunnelRow[] {
  const chosen = pick(events, filter);
  const counts = FUNNEL_STEPS.map((step) => sessionsWith(chosen, step).size);
  return FUNNEL_STEPS.map((step, index) => ({
    step,
    sessions: counts[index],
    from_prev: index === 0 ? null : share(counts[index], counts[index - 1]),
    from_first: index === 0 ? null : share(counts[index], counts[0]),
  }));
}

export interface EntryStats {
  entry: EntryVariant;
  visits: number;
  /** Заявки через форму каталога: так воронка выглядит без Маршрута */
  requests: number;
  /** Получили готовое ТЗ */
  cards: number;
  /** Отправили ТЗ исполнителю: это и есть заказ */
  orders: number;
  request_share: number | null;
  card_share: number | null;
  order_share: number | null;
  /** Медиана секунд от входа до первой цифры цены проблемы: мера барьера первого шага */
  median_seconds_to_first_number: number | null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

/** Сравнение вариантов входа: каталог с формой заявки против входа через диагностику */
/**
 * Сравнение вариантов входа. Канал сужает выборку: замер на людях идёт по ссылкам с channel=partner,
 * и прогоны команды без этой метки в сравнение не попадают.
 */
export function entryStats(events: FunnelEvent[], origin: 'live' | 'seed', channel?: Channel): EntryStats[] {
  const entries: EntryVariant[] = ['catalog_form', 'catalog_route', 'route'];
  return entries.map((entry) => {
    const chosen = pick(events, { origin, entry, channel });
    const visits = sessionsWith(chosen, 'visit');
    const firstAt = (type: FunnelEvent['type']) => {
      const map = new Map<string, number>();
      for (const event of chosen) {
        if (event.type !== type) continue;
        const at = Date.parse(event.at);
        if (!map.has(event.session_id) || at < (map.get(event.session_id) as number)) map.set(event.session_id, at);
      }
      return map;
    };
    const visitAt = firstAt('visit');
    const numberAt = firstAt('first_number_shown');
    const seconds: number[] = [];
    for (const [session, at] of numberAt) {
      const start = visitAt.get(session);
      if (start != null && at >= start) seconds.push(Math.round((at - start) / 1000));
    }
    const requests = sessionsWith(chosen, 'request_submitted').size;
    const cards = sessionsWith(chosen, 'card_ready').size;
    const orders = sessionsWith(chosen, 'performer_selected').size;
    return {
      entry,
      visits: visits.size,
      requests,
      cards,
      orders,
      request_share: share(requests, visits.size),
      card_share: share(cards, visits.size),
      order_share: share(orders, visits.size),
      median_seconds_to_first_number: median(seconds),
    };
  });
}
