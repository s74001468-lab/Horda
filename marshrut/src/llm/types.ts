export interface LLMRequest {
  system: string;
  user: string;
  /** JSON Schema ожидаемого ответа */
  jsonSchema: Record<string, unknown>;
  maxTokens: number;
  signal?: AbortSignal;
}

/** Провайдер модели. Возвращает сырой текст ответа, разбор и проверку делает общий слой */
export interface LLMProvider {
  name: string;
  /** Есть ли ключи в окружении */
  isConfigured(): boolean;
  /** Примет ли провайдер вызов прямо сейчас: свой лимит запросов в минуту. Нет метода: всегда да */
  ready?(): boolean;
  complete(request: LLMRequest): Promise<string>;
}

export interface LLMResult<T> {
  data: T;
  /**
   * Кто ответил: имя провайдера, cache или template.
   * template значит, что модель недоступна и показан типовой текст. Экран обязан это подписать.
   */
  provider: string;
  ms: number;
  attempts: number;
}
