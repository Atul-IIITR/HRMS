import { useState } from 'react';
import { Send, Quote, FileText } from 'lucide-react';
import { useAiStatus, useAskPolicy, usePolicySuggestions } from './ai.api';
import { AiDisabledBanner } from './AiDisabledBanner';
import { Card, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { Spinner } from '../../components/ui/Feedback';
import type { PolicyAnswer } from '../../types';

interface QA {
  question: string;
  answer?: PolicyAnswer;
  error?: string;
  loading: boolean;
}

export function PolicyAssistantPage() {
  const status = useAiStatus();
  const enabled = status.data?.enabled ?? false;
  const suggestions = usePolicySuggestions(enabled);
  const ask = useAskPolicy();
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<QA[]>([]);

  const submit = async (q: string) => {
    const query = q.trim();
    if (!query) return;
    setQuestion('');
    const entry: QA = { question: query, loading: true };
    setHistory((h) => [entry, ...h]);
    try {
      const answer = await ask.mutateAsync(query);
      setHistory((h) => h.map((x) => (x === entry ? { ...x, answer, loading: false } : x)));
    } catch (err) {
      setHistory((h) =>
        h.map((x) => (x === entry ? { ...x, error: (err as { message?: string })?.message, loading: false } : x)),
      );
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-800">Policy assistant</h2>
        <p className="text-sm text-slate-500">
          Ask about company HR policy. Answers come only from the policy document — it says “I don’t know” for anything
          not covered.
        </p>
      </div>

      {!enabled && <AiDisabledBanner feature="The policy assistant" />}

      <Card>
        <CardBody className="space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(question);
            }}
            className="flex gap-2"
          >
            <Input
              placeholder="e.g. How many casual leave days do I get?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              disabled={!enabled}
            />
            <Button type="submit" disabled={!enabled || !question.trim()} loading={ask.isPending}>
              <Send className="h-4 w-4" /> Ask
            </Button>
          </form>

          {enabled && suggestions.data?.questions.length ? (
            <div className="flex flex-wrap gap-2">
              {suggestions.data.questions.map((q) => (
                <button
                  key={q}
                  onClick={() => submit(q)}
                  className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:border-brand-300 hover:bg-brand-50"
                >
                  {q}
                </button>
              ))}
            </div>
          ) : null}
        </CardBody>
      </Card>

      <div className="space-y-3">
        {history.map((qa, i) => (
          <Card key={i}>
            <CardBody>
              <p className="text-sm font-medium text-slate-800">{qa.question}</p>
              <div className="mt-2">
                {qa.loading ? (
                  <div className="flex items-center gap-2 text-sm text-slate-500">
                    <Spinner /> Thinking…
                  </div>
                ) : qa.error ? (
                  <p className="text-sm text-red-600">{qa.error}</p>
                ) : qa.answer ? (
                  <AnswerBlock answer={qa.answer} />
                ) : null}
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}

function AnswerBlock({ answer }: { answer: PolicyAnswer }) {
  const idk = !answer.grounded;
  return (
    <div>
      <p className={idk ? 'text-sm font-medium text-amber-700' : 'text-sm text-slate-700'}>{answer.answer}</p>
      {answer.sources.length > 0 && (
        <div className="mt-3 space-y-2">
          {answer.sources.map((s, i) => (
            <div key={i} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-brand-700">
                <FileText className="h-3.5 w-3.5" />
                {s.section}
                {s.page != null && <span className="text-slate-400">· page {s.page}</span>}
              </div>
              <p className="mt-1 flex gap-1.5 text-xs italic text-slate-600">
                <Quote className="h-3.5 w-3.5 flex-shrink-0 text-slate-300" />
                {s.evidence}
              </p>
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-[11px] text-slate-400">Source: {answer.fileName}</p>
    </div>
  );
}
