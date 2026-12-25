import { env } from '../../../config/env';
import { createGeminiProvider } from './gemini.provider';
import { createOpenAiProvider } from './openai.provider';
import { AiProviderError, type GenerateJsonParams, type LlmProvider } from './types';

export type { LlmProvider } from './types';
export { AiProviderError } from './types';

/** Sensible, current default models when AI_MODEL is left blank. */
const DEFAULT_MODELS: Record<string, string> = {
  gemini: 'gemini-flash-lite-latest',
  openai: 'gpt-4o-mini',
};

const REQUEST_TIMEOUT_MS = 30_000;

/** Returns the configured provider, or null when AI is disabled (no provider/key). */
export function getProvider(): LlmProvider | null {
  if (!env.aiEnabled) return null;
  const model = env.AI_MODEL || DEFAULT_MODELS[env.AI_PROVIDER] || '';
  if (env.AI_PROVIDER === 'gemini') return createGeminiProvider(env.AI_API_KEY, model);
  if (env.AI_PROVIDER === 'openai') return createOpenAiProvider(env.AI_API_KEY, model);
  return null;
}

export interface AiStatus {
  enabled: boolean;
  provider: string | null;
  model: string | null;
}

export function getAiStatus(): AiStatus {
  const provider = getProvider();
  return {
    enabled: Boolean(provider),
    provider: provider?.name ?? null,
    model: provider?.model ?? null,
  };
}

/** Run a provider call with a hard timeout so a slow provider cannot hang a request. */
export async function generateJsonWithTimeout(
  provider: LlmProvider,
  params: Omit<GenerateJsonParams, 'signal'>,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await provider.generateJson({ ...params, signal: controller.signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new AiProviderError('AI_TIMEOUT', 'The AI provider took too long to respond.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
