import { AiProviderError, parseJsonFromText, type GenerateJsonParams, type LlmProvider } from './types';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Google Gemini provider. Requests strict JSON via responseMimeType. */
export function createGeminiProvider(apiKey: string, model: string): LlmProvider {
  return {
    name: 'gemini',
    model,
    async generateJson({ system, user, maxOutputTokens = 2048, signal }: GenerateJsonParams) {
      const res = await fetch(`${BASE}/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new AiProviderError('AI_PROVIDER_ERROR', `Gemini error ${res.status}: ${body.slice(0, 200)}`);
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new AiProviderError('AI_EMPTY_RESPONSE', 'Gemini returned an empty response.');
      return parseJsonFromText(text);
    },
  };
}
