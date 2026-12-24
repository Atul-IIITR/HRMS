import { AiProviderError, parseJsonFromText, type GenerateJsonParams, type LlmProvider } from './types';

const ENDPOINT = 'https://api.openai.com/v1/chat/completions';

/** OpenAI Chat Completions provider. Requests JSON via response_format. */
export function createOpenAiProvider(apiKey: string, model: string): LlmProvider {
  return {
    name: 'openai',
    model,
    async generateJson({ system, user, maxOutputTokens = 2048, signal }: GenerateJsonParams) {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal,
        body: JSON.stringify({
          model,
          temperature: 0.1,
          max_tokens: maxOutputTokens,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new AiProviderError('AI_PROVIDER_ERROR', `OpenAI error ${res.status}: ${body.slice(0, 200)}`);
      }
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = data.choices?.[0]?.message?.content;
      if (!text) throw new AiProviderError('AI_EMPTY_RESPONSE', 'OpenAI returned an empty response.');
      return parseJsonFromText(text);
    },
  };
}
