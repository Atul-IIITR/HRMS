export interface GenerateJsonParams {
  system: string;
  user: string;
  /** Hard cap on output tokens to bound cost/latency. */
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

/** Minimal provider contract — returns a parsed JSON object from the model. */
export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  generateJson(params: GenerateJsonParams): Promise<unknown>;
}

export class AiProviderError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'AiProviderError';
  }
}

/** Best-effort extraction of a JSON object from a model's text response. */
export function parseJsonFromText(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        /* fall through */
      }
    }
    throw new AiProviderError('AI_BAD_JSON', 'The AI provider did not return valid JSON.');
  }
}
