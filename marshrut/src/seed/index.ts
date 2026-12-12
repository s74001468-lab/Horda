import { z } from 'zod';
import {
  HintSchema,
  HypothesisSchema,
  IndustrySchema,
  PassportSchema,
  PerformerSchema,
  SandboxScenarioSchema,
  SolutionSchema,
} from '../contracts';
import { DemoScenarioSchema } from '../contracts/demo';
import demoScenariosJson from '../../seed/demo-scenarios.json';
import hintsJson from '../../seed/hints.json';
import hypothesesJson from '../../seed/hypotheses.json';
import industriesJson from '../../seed/industries.json';
import passportsJson from '../../seed/passports.json';
import performersJson from '../../seed/performers.json';
import sandboxJson from '../../seed/sandbox.json';
import solutionsJson from '../../seed/solutions.json';

/**
 * Сид: демонстрационные данные из папки seed/. Все записи проходят проверку контрактами при загрузке.
 * Сид общий для всех посетителей и только на чтение: записи сессий лежат в хранилище отдельно.
 * Имена исполнителей и заказчиков вымышлены. Настоящие профили добавляются только с согласия студий.
 */
export const seed = {
  industries: z.array(IndustrySchema).parse(industriesJson),
  solutions: z.array(SolutionSchema).parse(solutionsJson),
  performers: z.array(PerformerSchema).parse(performersJson),
  passports: z.array(PassportSchema).parse(passportsJson),
  hints: z.array(HintSchema).parse(hintsJson),
  hypotheses: z.array(HypothesisSchema).parse(hypothesesJson),
  sandbox: z.array(SandboxScenarioSchema).parse(sandboxJson),
  demoScenarios: z.array(DemoScenarioSchema).parse(demoScenariosJson),
};

export type Seed = typeof seed;
