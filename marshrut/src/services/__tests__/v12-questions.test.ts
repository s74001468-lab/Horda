import { beforeEach, describe, expect, it } from 'vitest';
import { QuestionsBodySchema, QuestionsResponseSchema, type BaseQuestion } from '../../contracts/v12';
import { clearLLMCache } from '../../llm';
import type { LLMProvider } from '../../llm/types';
import { cleanQuestion, nicheQuestions, saidByCustomer } from '../v12-questions';

const SAID = 'Мы птицефабрика, слишком рано забиваем кур: не следим, какая птица набрала вес. У нас 6 птичников.';
const scope: BaseQuestion = { key: 'scope', h: 'Какой брак у вас встречается чаще?', lab: 'Частый брак', type: 'multi', o: ['Упаковка и маркировка', 'Форма и размер'] };
const scale: BaseQuestion = { key: 'scale', h: 'На скольких линиях брак проверяют глазами?', lab: 'Линий с контролёрами', type: 'single', o: ['Одна линия', '2-5 линий', 'Больше 5 линий', 'Не считали'] };
const goal: BaseQuestion = { key: 'goal', h: 'Какой результат по браку будет успехом?', lab: 'Результат', type: 'multi', o: ['Брак не доходит до покупателя'] };

const raw = (over: Record<string, unknown> = {}) => ({
  key: 'scope',
  h: 'что вы упускаете в росте птицы',
  mark: 'росте птицы',
  lab: 'что упускаем:',
  hint: '',
  options: ['Не видно, какая птица набрала вес', 'Партии растут неравномерно', 'Кормим всех одинаково', 'Забиваем всех в один день'],
  picked: ['не видно, какая птица набрала вес.'],
  ...over,
});
const answer = (questions: unknown[]) => JSON.stringify({ questions });
const fake = (name: string, replies: string[]): LLMProvider & { seen: string[] } => {
  const seen: string[] = [];
  return { name, seen, isConfigured: () => true, complete: async (request: { user: string }) => (seen.push(request.user), replies[Math.min(seen.length, replies.length) - 1]) };
};
const body = (over: Record<string, unknown> = {}) =>
  QuestionsBodySchema.parse({ text: SAID, industry: 'АПК и сельское хозяйство', niche: 'птицефабрика', task: 'Видеть, какая птица набрала вес', sub: null, base: [scope, scale, goal], ...over });

beforeEach(() => clearLLMCache());

describe('вопрос под нишу: проверка одного вопроса', () => {
  it('приводит к виду договора: знак вопроса, подпись без двоеточия, выделение из самого вопроса', () => {
    const { question } = cleanQuestion(raw(), scope, SAID);
    expect(question).toEqual({
      key: 'scope',
      h: 'Что вы упускаете в росте птицы?',
      mark: 'росте птицы',
      lab: 'Что упускаем',
      hint: null,
      o: ['Не видно, какая птица набрала вес', 'Партии растут неравномерно', 'Кормим всех одинаково', 'Забиваем всех в один день'],
      picked: ['Не видно, какая птица набрала вес'],
    });
  });

  it('выделение не из вопроса отбрасывается, длинная подпись заменяется подписью банка', () => {
    const { question } = cleanQuestion(raw({ mark: 'загоны', lab: 'Очень длинная подпись строки для брифа' }), scope, SAID);
    expect(question?.mark).toBeNull();
    expect(question?.lab).toBe('Частый брак');
  });

  it('вариант Другое, повтор и вариант с числом не из описания выбрасываются', () => {
    const options = ['Другое', 'Партии растут неравномерно', 'партии растут неравномерно.', 'Теряем 40 голов в день', 'Кормим всех одинаково', 'Забиваем всех в один день', 'В 6 птичниках разный вес'];
    const { question } = cleanQuestion(raw({ options, picked: [] }), scope, SAID);
    expect(question?.o).toEqual(['Партии растут неравномерно', 'Кормим всех одинаково', 'Забиваем всех в один день', 'В 6 птичниках разный вес']);
  });

  it('меньше трёх годных вариантов: вопроса нет, сайт оставит вопрос банка', () => {
    const result = cleanQuestion(raw({ options: ['Партии растут неравномерно', 'Другое', 'Свой вариант'] }), scope, SAID);
    expect(result.question).toBeNull();
    expect(result.why).toContain('scope');
  });

  it('объём: диапазоны с числами допустимы, отмеченных заранее нет, выход Не считали добавляется', () => {
    const { question } = cleanQuestion(raw({ key: 'scale', h: 'Сколько у вас птичников?', mark: 'птичников', lab: 'Птичников', options: ['До 5', '5–20', 'Больше 20'], picked: ['До 5'] }), scale, SAID);
    expect(question?.o).toEqual(['До 5', '5-20', 'Больше 20', 'Не считали']);
    expect(question?.picked).toEqual([]);
  });

  it('число в вопросе только из описания: своё число модели отклоняет вопрос', () => {
    expect(cleanQuestion(raw({ h: 'Что происходит в ваших 6 птичниках?', mark: '' }), scope, SAID).question?.h).toBe('Что происходит в ваших 6 птичниках?');
    expect(cleanQuestion(raw({ h: 'Что происходит в ваших 12 птичниках?' }), scope, SAID).question).toBeNull();
  });

  it('заранее отмечается только то, что заказчик сказал сам, а не подпись задачи от модели', () => {
    const text = 'Строим дома. Сметы считаем вручную в Excel, клиенты уходят к другим. Учёт в 1С.';
    const said = `${text}\nСчитать сметы быстрее\nСотрудник сразу видит готовую заявку`;
    const options = ['Вручную в Excel', 'Сотрудник видит готовую заявку', 'В сметной программе', 'Выгрузка из 1С'];
    const { question } = cleanQuestion(raw({ options, picked: options }), scope, said, text);
    // Готовую заявку придумала модель во второй строке карточки: заказчик о ней не говорил
    expect(question?.picked).toEqual(['Вручную в Excel', 'Выгрузка из 1С']);
    expect(saidByCustomer('Заявки из CRM', 'ведём клиентов в crm и в тетрадке')).toBe(true);
    expect(saidByCustomer('Турист получает ответ в тот же день', 'Не успеваем отвечать на заявки на экскурсии')).toBe(false);
  });

  it('отмечено всё: отметки снимаются; у результата заранее не отмечено ничего, его выбирает заказчик', () => {
    const options = ['Птицу забивают слишком рано', 'За весом не следят', 'Птица растёт неравномерно'];
    const text = 'Птицефабрика. Птицу забивают слишком рано, за весом никто не следит, птица растёт неравномерно.';
    expect(cleanQuestion(raw({ options, picked: options }), scope, `${text}\nСледить за весом птицы`, text).question?.picked).toEqual([]);
    expect(cleanQuestion(raw({ key: 'goal', options, picked: options.slice(0, 1) }), goal, SAID).question?.picked).toEqual([]);
  });

  it('вариант отмечается, если заказчик назвал программу или сказал не меньше половины его слов', () => {
    const vet = 'Ветклиника. Хозяева животных забывают про прививки, администраторы обзванивают по списку из программы.';
    expect(saidByCustomer('В программе учёта животных', vet)).toBe(true);
    expect(saidByCustomer('В журнале на стойке', vet)).toBe(false);
    expect(saidByCustomer('В сметной программе', 'Сметы считаем вручную в Excel, клиенты уходят.')).toBe(false);
  });

  it('цена работ, окупаемость и обещания в вопросе и вариантах не проходят', () => {
    expect(cleanQuestion(raw({ h: 'Какая окупаемость вас устроит?' }), goal, SAID).question).toBeNull();
    const { question } = cleanQuestion(raw({ options: ['Гарантированно меньше потерь', 'Партии растут ровно', 'Видно вес каждой партии', 'Забой по готовности', 'Меньше ручной работы'] }), goal, SAID);
    expect(question?.o).toEqual(['Партии растут ровно', 'Видно вес каждой партии', 'Забой по готовности', 'Меньше ручной работы']);
  });
});

describe('вопросы под нишу: узел целиком', () => {
  const three = [raw(), raw({ key: 'scale', h: 'Сколько у вас птичников?', mark: 'птичников', lab: 'Птичников', options: ['До 5', '5-20', 'Больше 20', 'Не считали'], picked: [] }), raw({ key: 'goal', h: 'Какой результат будет успехом?', mark: 'успехом', lab: 'Результат', picked: [] })];

  it('без модели список пуст, provider rules', async () => {
    const result = await nicheQuestions(body(), { providers: [] });
    expect(result).toMatchObject({ questions: [], provider: 'rules', attempts: 0 });
  });

  it('три вопроса по договору, личные данные до модели не доходят', async () => {
    const model = fake('deepseek', [answer(three)]);
    const result = await nicheQuestions(body({ text: `${SAID} Звоните Ивану Петрову +7 918 123-45-67` }), { providers: [model] });
    expect(QuestionsResponseSchema.safeParse(result).success).toBe(true);
    expect(result.provider).toBe('deepseek');
    expect(result.questions.map((item) => item.key)).toEqual(['scope', 'scale', 'goal']);
    expect(model.seen[0]).not.toContain('918 123-45-67');
    expect(model.seen[0]).toContain('типовые вопросы');
  });

  it('неполный ответ: одна попытка исправиться, на повторе годные вопросы принимаются', async () => {
    const model = fake('deepseek', [answer([three[0], raw({ key: 'scale', h: 'Какой срок окупаемости подойдёт?' })]), answer([three[0], three[2]])]);
    const result = await nicheQuestions(body(), { providers: [model] });
    expect(model.seen).toHaveLength(2);
    expect(result.questions.map((item) => item.key)).toEqual(['scope', 'goal']);
  });

  it('чужой ключ и вопрос, которого не просили, не попадают в ответ', async () => {
    const model = fake('deepseek', [answer([...three, raw({ key: 'budget', h: 'Какой у вас бюджет?' })])]);
    const result = await nicheQuestions(body({ base: [scope] }), { providers: [model] });
    expect(result.questions.map((item) => item.key)).toEqual(['scope']);
  });

  it('отказ модели: список пуст, provider rules', async () => {
    const broken: LLMProvider = { name: 'deepseek', isConfigured: () => true, complete: async () => { throw new Error('сеть'); } };
    const result = await nicheQuestions(body(), { providers: [broken] });
    expect(result).toMatchObject({ questions: [], provider: 'rules' });
  });
});

describe('разговорные слова заказчика', () => {
  it('по телефону отмечает звонки, без лишних вариантов', () => {
    const text = 'Заявки от магазинов приходят в WhatsApp, Telegram и по телефону, операторы вбивают в 1С';
    expect(saidByCustomer('Звонки на телефоны компании', text)).toBe(true);
    expect(saidByCustomer('Через форму на сайте', text)).toBe(false);
    expect(saidByCustomer('Электронная почта', text)).toBe(false);
  });
});

