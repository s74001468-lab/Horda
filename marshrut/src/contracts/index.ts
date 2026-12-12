import { z } from 'zod';

/**
 * Контракты данных Маршрута. Единственный источник правды о полях.
 * Любое изменение данных начинается здесь, потом правятся ядро, API и экраны.
 * Производные величины (потери, полнота ТЗ, вывод, репутация) в базе не хранятся: их считает ядро при чтении.
 * Маршрут не держит денег и не назначает цен: он собирает ТЗ, проверяет стороны и сводит их.
 * Подробности: docs/03-data-contracts.md
 */

// ---------- Справочники ----------

export const RoleSchema = z.enum(['finance', 'operations', 'commercial']);
export type Role = z.infer<typeof RoleSchema>;

export const ROLE_LABELS: Record<Role, string> = {
  finance: 'Финансовый директор',
  operations: 'Операционный директор',
  commercial: 'Коммерческий директор',
};

/** Кем посетитель смотрит прототип. Регистрации нет, роль переключается панелью в шапке */
export const PersonaSchema = z.enum(['customer', 'performer', 'operator']);
export type Persona = z.infer<typeof PersonaSchema>;

/** Канал, из которого пришёл заказчик. Нужен для воронки (пункт Г кейса) */
export const ChannelSchema = z.enum(['association', 'studio', 'partner', 'direct']);
export type Channel = z.infer<typeof ChannelSchema>;

export const CHANNEL_LABELS: Record<Channel, string> = {
  association: 'Сайт и мероприятия Ассоциации',
  studio: 'Заявки самих ИТ-компаний',
  partner: 'Партнёры: банк, бухгалтерский аутсорсинг',
  direct: 'Прямой заход',
};

/** Вариант входа. catalog_form: каталог с формой заявки (как было). catalog_route: каталог с кнопкой в Маршрут. route: сразу описание задачи */
export const EntryVariantSchema = z.enum(['catalog_form', 'catalog_route', 'route']);
export type EntryVariant = z.infer<typeof EntryVariantSchema>;

export const KpiDirectionSchema = z.enum(['decrease', 'increase']);
export type KpiDirection = z.infer<typeof KpiDirectionSchema>;

export const IndustrySchema = z.object({
  id: z.string(),
  name: z.string(),
  example: z.string(),
  /** Типовые жалобы руководителя в этой отрасли: кнопки на первом экране */
  complaints: z.array(z.string()).min(2).max(8),
});
export type Industry = z.infer<typeof IndustrySchema>;

export const RubRangeSchema = z
  .object({ min: z.number().int().nonnegative(), max: z.number().int().nonnegative() })
  .refine((v) => v.min <= v.max, { message: 'min должен быть не больше max' });
export type RubRange = z.infer<typeof RubRangeSchema>;

export const WeeksRangeSchema = z
  .object({ min: z.number().int().positive(), max: z.number().int().positive() })
  .refine((v) => v.min <= v.max, { message: 'min должен быть не больше max' });

// ---------- Каталог типов решений (он же витрина маркетплейса) ----------

export const SolutionSchema = z.object({
  id: z.string(),
  title: z.string(),
  /** Боль словами руководителя, без технических терминов */
  pain: z.string(),
  /** Результат на языке бизнеса */
  result: z.string(),
  /** Отрасли, где решение уместно. Пустой массив означает любую отрасль */
  industries: z.array(z.string()),
  roles: z.array(RoleSchema).min(1),
  /** Системы заказчика, с которыми решение обычно стыкуется */
  systems: z.array(z.string()),
  kpi: z.object({
    metric: z.string(),
    unit: z.string(),
    direction: KpiDirectionSchema,
    /** На сколько процентов проект должен сдвинуть текущее значение: цель в ТЗ */
    target_change_pct: z.number().min(1).max(95),
    /** Откуда берётся цифра при замере */
    data_source: z.string(),
    /** Вопрос о текущем значении показателя и быстрые ответы. value null: заказчик не замерял */
    baseline_question: z.string(),
    baseline_options: z.array(z.object({ label: z.string(), value: z.number().nullable() })).min(2).max(5),
  }),
  /** Слова и основы слов, по которым разбор без модели узнаёт тип решения. Нижний регистр */
  keywords: z.array(z.string()).min(1),
  /** Ориентир цены проекта. Демо-допущение: цену называет исполнитель в отклике, площадка цен не назначает */
  price_range_rub: RubRangeSchema,
  /** Типовой срок до результата в неделях. Демо-допущение */
  duration_weeks: WeeksRangeSchema,
  sandbox_id: z.string().nullable(),
});
export type Solution = z.infer<typeof SolutionSchema>;

// ---------- Описание задачи ----------

/** Поля ТЗ, которые заполняют фраза и уточняющие вопросы. У каждого есть происхождение */
export const CARD_FIELDS = [
  'hours_per_week',
  'people',
  'hourly_cost_rub',
  'error_cost_month_rub',
  'systems',
  'kpi_baseline',
  'budget_rub',
  'deadline_weeks',
] as const;
export type CardField = (typeof CARD_FIELDS)[number];

/** Числа ТЗ, которые заказчик правит на экране */
export const EDITABLE_FIELDS = [
  'hours_per_week',
  'hourly_cost_rub',
  'error_cost_month_rub',
  'kpi_baseline',
  'budget_rub',
  'deadline_weeks',
] as const;
export type EditableField = (typeof EDITABLE_FIELDS)[number];

export const FieldSourceSchema = z.object({
  /** answer: быстрый ответ. phrase: цитата из свободного текста. assumption: допущение площадки. edited: поправил сам заказчик */
  source: z.enum(['answer', 'phrase', 'assumption', 'edited']),
  /** Текст ответа, цитата или описание допущения */
  evidence: z.string(),
});
export type FieldSource = z.infer<typeof FieldSourceSchema>;

/** Числа и признаки, собранные из фразы и вопросов. null означает, что значение неизвестно */
export const DiagnosticFactsSchema = z.object({
  process: z.string(),
  /** Исходная фраза заказчика целиком, после маскирования: исполнитель читает её рядом с ТЗ */
  source_phrase: z.string().max(4000).default(''),
  pain: z.string(),
  hours_per_week: z.number().nonnegative().nullable(),
  people: z.number().int().nonnegative().nullable(),
  hourly_cost_rub: z.number().nonnegative().nullable(),
  /** Прямые потери в месяц: брак, простои, упущенные заказы, штрафы */
  error_cost_month_rub: z.number().nonnegative().nullable(),
  systems: z.array(z.string()),
  kpi_baseline: z.number().nullable(),
  /** Бюджет со слов заказчика. Площадка его не назначает */
  budget_rub: z.number().nonnegative().nullable(),
  /** Через сколько недель нужен результат */
  deadline_weeks: z.number().nonnegative().nullable(),
  /** От одного до трёх типов решений из каталога, первый главный */
  solution_ids: z.array(z.string()).min(1).max(3),
  sources: z.partialRecord(z.enum(CARD_FIELDS), FieldSourceSchema),
});
export type DiagnosticFacts = z.infer<typeof DiagnosticFactsSchema>;

/**
 * Первый вызов модели: разбор свободной фразы заказчика.
 * Схема плоская (строки, числа, булевы), чтобы её приняли оба провайдера.
 * У каждого числа есть парный признак *_known: модель не обязана выдумывать то, чего во фразе нет.
 */
export const PhraseParseSchema = z.object({
  understood: z.boolean().describe('false, если во фразе нет рабочей задачи компании'),
  process: z.string().describe('Какой процесс болит или что нужно сделать, одной фразой без оценок'),
  pain: z.string().describe('В чём потеря для компании, одной фразой на языке денег и времени'),
  solution_main: z.string().describe('id самого подходящего типа решения из каталога'),
  solution_alt: z.string().describe('id второго подходящего типа решения или пустая строка'),
  hours_known: z.boolean(),
  hours_per_week: z.number().describe('Часы в неделю на процесс, только если названы во фразе, иначе 0'),
  hours_quote: z.string().describe('Дословная цитата из фразы про часы или пустая строка'),
  people_known: z.boolean(),
  people: z.number().describe('Сколько человек занято процессом, только если названо, иначе 0'),
  people_quote: z.string().describe('Дословная цитата про число людей или пустая строка'),
  error_cost_known: z.boolean(),
  error_cost_month_rub: z.number().describe('Прямые потери в рублях за месяц, только если названы, иначе 0'),
  error_quote: z.string().describe('Дословная цитата про потери или пустая строка'),
  baseline_known: z.boolean(),
  kpi_baseline: z.number().describe('Текущее значение показателя для главного решения, только если названо, иначе 0'),
  baseline_quote: z.string().describe('Дословная цитата про текущее значение показателя или пустая строка'),
  budget_known: z.boolean(),
  budget_rub: z.number().describe('Бюджет проекта в рублях, только если назван во фразе, иначе 0'),
  budget_quote: z.string().describe('Дословная цитата про бюджет или пустая строка'),
  deadline_known: z.boolean(),
  deadline_weeks: z.number().describe('Через сколько недель нужен результат, только если срок назван, иначе 0'),
  deadline_quote: z.string().describe('Дословная цитата про срок или пустая строка'),
  systems: z.string().describe('Системы из списка, названные во фразе, через запятую, или пустая строка'),
});
export type PhraseParse = z.infer<typeof PhraseParseSchema>;

/** Второй вызов модели: тексты готового ТЗ. Чисел модель не добавляет */
export const TaskTextSchema = z.object({
  title: z.string().describe('Заголовок задачи до 70 знаков, на языке бизнеса'),
  summary: z.string().describe('Два-три предложения: что болит, во что обходится, что должно измениться. Только факты из входных данных'),
  kpi_wording: z.string().describe('Формулировка цели проекта одной фразой с цифрами из входных данных'),
});
export type TaskText = z.infer<typeof TaskTextSchema>;

/** Вариант быстрого ответа: что он записывает в факты */
export const QuestionOptionSchema = z.object({
  label: z.string(),
  /** Значения полей, которые ставит ответ. null у поля: заказчик не знает */
  set: z.object({
    hours_per_week: z.number().nullable().optional(),
    people: z.number().nullable().optional(),
    hourly_cost_rub: z.number().nullable().optional(),
    error_cost_month_rub: z.number().nullable().optional(),
    systems: z.array(z.string()).optional(),
    kpi_baseline: z.number().nullable().optional(),
    budget_rub: z.number().nullable().optional(),
    deadline_weeks: z.number().nullable().optional(),
  }),
});
export type QuestionOption = z.infer<typeof QuestionOptionSchema>;

/** Уточняющий вопрос. Диалог ведёт код по этой таблице, модель вопросы не придумывает */
export const QuestionSchema = z.object({
  id: z.string(),
  text: z.string(),
  hint: z.string(),
  /** Поля, которые закрывает вопрос. Если все уже известны из фразы, вопрос пропускается */
  fields: z.array(z.enum(CARD_FIELDS)).min(1),
  /** single: один ответ. multi: можно отметить несколько, значения объединяются */
  kind: z.enum(['single', 'multi']),
  options: z.array(QuestionOptionSchema).min(2).max(8),
});
export type Question = z.infer<typeof QuestionSchema>;

// ---------- ТЗ (карточка задачи) ----------

export const KpiSchema = z.object({
  metric: z.string(),
  unit: z.string(),
  direction: KpiDirectionSchema,
  baseline: z.number().nullable(),
  target: z.number().nullable(),
  data_source: z.string(),
});
export type Kpi = z.infer<typeof KpiSchema>;

/** Во что проблема обходится сейчас. Эффект при достижении цели считается отдельно и на лету: `estimateEffect` в core/potential */
export const PotentialSchema = z.object({
  /** Прямые потери за месяц: брак, простои, упущенные заказы. Это деньги, они стоят первой строкой */
  direct_loss_month_rub: z.number().nullable(),
  /** Стоимость занятого времени за месяц */
  time_cost_month_rub: z.number().nullable(),
  hours_month: z.number().nullable(),
  /** Сумма двух строк: цена проблемы в месяц */
  loss_month_rub: z.number().nullable(),
  /** Допущения расчёта человеческим языком. Показываются на экране */
  assumptions: z.array(z.string()),
});
export type Potential = z.infer<typeof PotentialSchema>;

/** Проверка качества ТЗ: шесть пунктов, каждый проверяет код */
export const QUALITY_KEYS = [
  'problem_described',
  'has_numbers',
  'kpi_measurable',
  'data_named',
  'budget_named',
  'deadline_named',
] as const;
export type QualityKey = (typeof QUALITY_KEYS)[number];

export const QualitySchema = z.object({
  problem_described: z.boolean(),
  has_numbers: z.boolean(),
  kpi_measurable: z.boolean(),
  data_named: z.boolean(),
  budget_named: z.boolean(),
  deadline_named: z.boolean(),
});
export type Quality = z.infer<typeof QualitySchema>;

export const QUALITY_LABELS: Record<QualityKey, string> = {
  problem_described: 'Проблема и процесс описаны',
  has_numbers: 'Есть масштаб в цифрах: время или деньги',
  kpi_measurable: 'Есть показатель результата и его значение сейчас',
  data_named: 'Названы системы, где лежат данные',
  budget_named: 'Назван бюджет',
  deadline_named: 'Назван срок',
};

/** С четырёх пунктов из шести ТЗ можно отправлять исполнителям */
export const QUALITY_MIN_TO_SEND = 4;
/** Меньше трёх пунктов: задача сырая, сначала консультация Ассоциации */
export const QUALITY_MIN_FOR_BRIEF = 3;

/** Вывод по ТЗ. ready: можно отправлять исполнителям. need_details: дописать пункты. it_diagnostics: сначала консультация Ассоциации */
export const VerdictSchema = z.enum(['ready', 'need_details', 'it_diagnostics']);
export type Verdict = z.infer<typeof VerdictSchema>;

/** Бюджет заказчика против ориентира цены из каталога */
export const BudgetFitSchema = z.enum(['unknown', 'below', 'within', 'above']);
export type BudgetFit = z.infer<typeof BudgetFitSchema>;

export const TaskStatusSchema = z.enum(['draft', 'sent', 'matched', 'in_work', 'done', 'to_it_diagnostics']);

export const TaskCardSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  session_id: z.string(),
  version: z.number().int().positive(),
  role: RoleSchema,
  industry_id: z.string(),
  channel: ChannelSchema,
  company_label: z.string().nullable(),
  /** Тексты от модели или из шаблона */
  title: z.string(),
  summary: z.string(),
  /** Формулировка цели проекта одной фразой */
  kpi_wording: z.string(),
  /** Кто написал тексты: имя провайдера, cache или template. Экран показывает это честно */
  text_by: z.string(),
  facts: DiagnosticFactsSchema,
  kpi: KpiSchema,
  status: TaskStatusSchema,
  /** Примеры, на которых заказчик пробовал решение. Только с его согласия, после маскирования */
  sample_examples: z.array(z.string()),
});
export type TaskCard = z.infer<typeof TaskCardSchema>;

// ---------- Исполнители, проверка надёжности, портфолио ----------

export const PerformerKindSchema = z.enum(['studio', 'specialist', 'junior']);
export type PerformerKind = z.infer<typeof PerformerKindSchema>;

/**
 * Проверка надёжности по открытым реестрам: главная боль заказчика по словам отраслевого эксперта.
 * В бою поля заполняет запрос по ИНН (ЕГРЮЛ, картотека арбитражных дел, приставы, реестр недобросовестных поставщиков).
 * В прототипе значения лежат в сиде и подписаны демонстрационными.
 */
export const ReliabilitySchema = z.object({
  /** Сколько лет юрлицу или ИП */
  registered_years: z.number().nonnegative(),
  /** Арбитражные дела, где исполнитель ответчик по неисполнению договора */
  court_cases_as_defendant: z.number().int().nonnegative(),
  /** Открытые исполнительные производства у приставов */
  enforcement_proceedings: z.number().int().nonnegative(),
  /** Запись в реестре недобросовестных поставщиков */
  in_unfair_suppliers_registry: z.boolean(),
  /** Банкротство или ликвидация */
  bankruptcy: z.boolean(),
  checked_at: z.string(),
});
export type Reliability = z.infer<typeof ReliabilitySchema>;

export const PerformerSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: PerformerKindSchema,
  /** Обязателен для начинающего: в подбор он идёт только парой с наставником */
  mentor_id: z.string().nullable(),
  city: z.string(),
  about: z.string(),
  industries: z.array(z.string()),
  stack: z.array(z.string()),
  solution_ids: z.array(z.string()).min(1),
  /** Оператор проверил портфолио и поговорил с двумя прежними заказчиками */
  verified_by_association: z.boolean(),
  /** Проверка по реестрам. null у начинающего: за пару отвечает наставник, проверяется он */
  reliability: ReliabilitySchema.nullable(),
  can_start_in_days: z.number().int().nonnegative(),
  is_demo: z.boolean(),
});
export type Performer = z.infer<typeof PerformerSchema>;

export const OutcomeSchema = z.enum(['full', 'partial', 'missed']);
export type Outcome = z.infer<typeof OutcomeSchema>;

export const OUTCOME_LABELS: Record<Outcome, string> = {
  full: 'Цель достигнута',
  partial: 'Цель достигнута частично',
  missed: 'Цель не достигнута',
};

/**
 * Запись портфолио: проект с цифрой было, цель и факт, которую подтвердил заказчик.
 * В интерфейсе называется подтверждённый результат. Из записей считается счёт исполнителя.
 * Неудача тоже запись: она входит в счёт.
 */
export const PassportSchema = z.object({
  id: z.string(),
  request_id: z.string().nullable(),
  /** Сессия, в которой запись появилась. null у сида: сид виден всем и не меняется */
  session_id: z.string().nullable(),
  performer_id: z.string(),
  /** Наставник, если проект вёл начинающий в паре */
  mentor_id: z.string().nullable(),
  client_id: z.string(),
  /** Обезличенное описание заказчика: отрасль и город. Показывается всегда */
  client_public: z.string(),
  /** Название заказчика. Показывается только при client_consent */
  client_name: z.string().nullable(),
  client_consent: z.boolean(),
  industry_id: z.string(),
  solution_id: z.string(),
  task_title: z.string(),
  kpi: z.object({
    metric: z.string(),
    unit: z.string(),
    direction: KpiDirectionSchema,
    baseline: z.number(),
    target: z.number(),
    fact: z.number(),
  }),
  outcome: OutcomeSchema,
  /** Сумма договора со слов сторон. Деньги через площадку не идут */
  sum_rub: z.number().int().positive(),
  days: z.number().int().positive(),
  confirmed_at: z.string(),
  /** Повторный проект того же заказчика с тем же исполнителем */
  repeat: z.boolean(),
  /** platform: стороны встретились на площадке, итог подтвердил заказчик. before_platform: прежний проект, оператор подтвердил звонком, вес ниже */
  origin: z.enum(['platform', 'before_platform']),
});
export type Passport = z.infer<typeof PassportSchema>;

export const ReputationLevelSchema = z.enum(['new', 'confirmed', 'reliable']);
export type ReputationLevel = z.infer<typeof ReputationLevelSchema>;

export const REPUTATION_LEVEL_LABELS: Record<ReputationLevel, string> = {
  new: 'Новый',
  confirmed: 'С историей',
  reliable: 'Надёжный',
};

export const ReputationSchema = z.object({
  /** Индекс от 0 до 1 для подбора и оператора. null, пока проектов меньше двух или заказчик один */
  value: z.number().min(0).max(1).nullable(),
  projects: z.number().int().nonnegative(),
  /** Сколько проектов достигли цели полностью. Заказчик видит счёт, а не индекс */
  goals_reached: z.number().int().nonnegative(),
  partial: z.number().int().nonnegative(),
  /** Цель не достигнута: такие проекты тоже видны */
  missed: z.number().int().nonnegative(),
  clients: z.number().int().nonnegative(),
  has_repeat: z.boolean(),
  level: ReputationLevelSchema,
});
export type Reputation = z.infer<typeof ReputationSchema>;

// ---------- Подбор ----------

export const MatchFactorsSchema = z.object({
  industry: z.number().min(0).max(1),
  stack: z.number().min(0).max(1),
  reputation: z.number().min(0).max(1),
  start: z.number().min(0).max(1),
});
export type MatchFactors = z.infer<typeof MatchFactorsSchema>;

export const MatchSchema = z.object({
  task_id: z.string(),
  performer_id: z.string(),
  /** Наставник, если кандидат идёт парой */
  mentor_id: z.string().nullable(),
  score: z.number().min(0).max(1),
  factors: MatchFactorsSchema,
  /** Объяснение выбора. Собирает код по факторам, модель здесь не вызывается */
  explanation: z.string(),
});
export type Match = z.infer<typeof MatchSchema>;

// ---------- Заявка: ТЗ ушло исполнителю, он ответил предложением ----------

/** Что пишет модель для отклика. Цену и срок называет только человек */
export const OfferTextSchema = z.object({
  summary: z.string().describe('Два предложения: как исполнитель решит задачу и что изменится в работе заказчика. Без цифр'),
  needs_from_client: z.string().describe('Что нужно от заказчика для старта и вопросы к ТЗ: до четырёх пунктов через точку с запятой'),
  tech_line: z.string().describe('Одна строка о том, на чём будет сделано решение, из стека исполнителя'),
});
export type OfferText = z.infer<typeof OfferTextSchema>;

export const OfferSchema = z.object({
  /** Цена и срок исполнителя. Площадка их не назначает */
  price_rub: z.number().int().positive(),
  weeks: z.number().int().positive(),
  /** Цель по показателю, за которую берётся исполнитель. Пусто: он согласен с целью из ТЗ */
  kpi_target: z.number().nonnegative().nullable().optional(),
  text: OfferTextSchema,
  /** Кто написал черновик текста: имя провайдера, cache или template */
  drafted_by: z.string(),
});
export type Offer = z.infer<typeof OfferSchema>;

/**
 * sent: ТЗ у исполнителя. offered: исполнитель ответил предложением. accepted: заказчик принял, стороны получили контакты
 * и заключают договор напрямую. done: заказчик подтвердил итог. declined: одна из сторон отказалась.
 */
export const RequestStateSchema = z.enum(['sent', 'offered', 'accepted', 'done', 'declined']);
export type RequestState = z.infer<typeof RequestStateSchema>;

export const REQUEST_STATE_LABELS: Record<RequestState, string> = {
  sent: 'ТЗ у исполнителя, ждём отклик',
  offered: 'Исполнитель прислал предложение',
  accepted: 'Предложение принято, контакты открыты',
  done: 'Работа сдана, итог подтверждён',
  declined: 'Отказ',
};

export const ActorSchema = z.enum(['customer', 'performer', 'operator', 'system']);
export type Actor = z.infer<typeof ActorSchema>;

export const RequestActionSchema = z.enum(['offer', 'decline', 'accept', 'complete']);
export type RequestAction = z.infer<typeof RequestActionSchema>;

export const RequestEventSchema = z.object({
  action: RequestActionSchema,
  from: RequestStateSchema,
  to: RequestStateSchema,
  actor: ActorSchema,
  at: z.string(),
  note: z.string().nullable(),
});
export type RequestEvent = z.infer<typeof RequestEventSchema>;

/** Итог проекта со слов заказчика. Цифра результата нужна, чтобы проект попал в портфолио исполнителя */
export const RequestResultSchema = z.object({
  outcome: OutcomeSchema,
  kpi_fact: z.number().nullable(),
  note: z.string().nullable(),
});
export type RequestResult = z.infer<typeof RequestResultSchema>;

export const RequestSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  session_id: z.string(),
  task_id: z.string(),
  performer_id: z.string(),
  mentor_id: z.string().nullable(),
  state: RequestStateSchema,
  offer: OfferSchema.nullable(),
  result: RequestResultSchema.nullable(),
  events: z.array(RequestEventSchema),
});
export type Request = z.infer<typeof RequestSchema>;

// ---------- Сессии и журнал событий ----------

/** Демо-сессия. Каждая запись, созданная посетителем, несёт её id. Сид общий и только на чтение */
export const DemoSessionSchema = z.object({
  id: z.string(),
  created_at: z.string(),
  role: RoleSchema.nullable(),
  channel: ChannelSchema,
  entry: EntryVariantSchema,
  persona: PersonaSchema,
});
export type DemoSession = z.infer<typeof DemoSessionSchema>;

/** Шаги воронки: от захода до подтверждённого результата */
export const FUNNEL_STEPS = [
  'visit',
  'diagnostic_started',
  'first_number_shown',
  'card_ready',
  'performer_selected',
  'offer_received',
  'contact_exchanged',
  'result_confirmed',
] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export const FUNNEL_STEP_LABELS: Record<FunnelStep, string> = {
  visit: 'Открыл страницу',
  diagnostic_started: 'Описал задачу',
  first_number_shown: 'Увидел цену проблемы',
  card_ready: 'Получил ТЗ',
  performer_selected: 'Отправил ТЗ исполнителю',
  offer_received: 'Получил предложение',
  contact_exchanged: 'Принял предложение, контакты открыты',
  result_confirmed: 'Подтвердил результат',
};

export const EventTypeSchema = z.enum([
  ...FUNNEL_STEPS,
  'request_submitted',
  'sandbox_tried',
  'hint_opened',
  'card_shared',
  'curator_requested',
  'it_diagnostics_requested',
  /** Заказчик нажал на платный расширенный подбор: замер готовности платить */
  'extended_requested',
]);
export type EventType = z.infer<typeof EventTypeSchema>;

export const FunnelEventSchema = z.object({
  id: z.string(),
  at: z.string(),
  session_id: z.string(),
  type: EventTypeSchema,
  role: RoleSchema.nullable(),
  industry_id: z.string().nullable(),
  channel: ChannelSchema,
  entry: EntryVariantSchema,
  /** live: живая сессия. seed: демонстрационная запись. Экран оператора показывает их раздельно и не суммирует */
  origin: z.enum(['live', 'seed']),
});
export type FunnelEvent = z.infer<typeof FunnelEventSchema>;

/** Журнал вызовов модели: панель под капотом на экране оператора */
export const LlmCallSchema = z.object({
  at: z.string(),
  node: z.string(),
  provider: z.string(),
  ms: z.number().nonnegative(),
  attempt: z.number().int().positive(),
  schema_ok: z.boolean(),
  cache_hit: z.boolean(),
  error: z.string().nullable(),
});
export type LlmCall = z.infer<typeof LlmCallSchema>;

// ---------- Подсказки (обучение по ходу дела) и проба на примере ----------

export const HintPlaceSchema = z.enum(['losses', 'quality', 'performers']);

/**
 * Раскрывающаяся подсказка внутри экрана: обучение по ходу дела (пункт В кейса).
 * Всплывающих окон нет: на телефоне они перекрывают главную кнопку.
 * Подсказки с place quality привязаны к пункту проверки ТЗ и кончаются действием.
 */
export const HintSchema = z.object({
  id: z.string(),
  place: HintPlaceSchema,
  quality_key: z.enum(QUALITY_KEYS).nullable(),
  title: z.string(),
  body: z.string(),
  /** Что сделать за 15 минут, чтобы закрыть пункт или двинуться дальше */
  action: z.string(),
});
export type Hint = z.infer<typeof HintSchema>;

/** Гипотеза с проверкой и порогом. Живёт на экране оператора и в питче. Результат вписывает роль А */
export const HypothesisSchema = z.object({
  id: z.string(),
  text: z.string(),
  check: z.string(),
  threshold: z.string(),
  /** Что делаем, если не подтвердилась */
  fallback: z.string(),
  result: z.string().nullable(),
  decision: z.string().nullable(),
});
export type Hypothesis = z.infer<typeof HypothesisSchema>;

export const SandboxScenarioSchema = z.object({
  id: z.string(),
  solution_id: z.string(),
  title: z.string(),
  instruction: z.string(),
  samples: z.array(z.object({ industry_id: z.string(), label: z.string(), text: z.string() })).min(1),
  manual_minutes: z.number().positive(),
});
export type SandboxScenario = z.infer<typeof SandboxScenarioSchema>;

/** Что возвращает модель в пробе на примере. Схема плоская */
export const SandboxResultSchema = z.object({
  intent: z.string().describe('Чего хочет автор сообщения, одной фразой'),
  fields: z.string().describe('Извлечённые данные в виде: название: значение; название: значение'),
  draft_reply: z.string().describe('Черновик ответа клиенту или черновик документа, до 600 знаков'),
  needs_human: z.boolean().describe('true, если сотрудник должен проверить или уточнить'),
  why: z.string().describe('Что именно нужно уточнить или проверить, одной фразой'),
});
export type SandboxResult = z.infer<typeof SandboxResultSchema>;
