import { Sparkles } from 'lucide-react';

/** Shown when no AI provider/key is configured. The rest of the app works regardless. */
export function AiDisabledBanner({ feature }: { feature: string }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
      <Sparkles className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-500" />
      <div className="text-sm text-amber-800">
        <p className="font-medium">{feature} is currently disabled.</p>
        <p className="mt-0.5 text-amber-700">
          This feature calls a real LLM. To enable it, set <code className="rounded bg-amber-100 px-1">AI_PROVIDER</code>{' '}
          and <code className="rounded bg-amber-100 px-1">AI_API_KEY</code> in <code className="rounded bg-amber-100 px-1">backend/.env</code>{' '}
          and restart the server. Everything else in the app works without it.
        </p>
      </div>
    </div>
  );
}
