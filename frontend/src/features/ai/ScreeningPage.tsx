import { useState } from 'react';
import { Check, X, FileSearch, Quote } from 'lucide-react';
import { useAiStatus, useEvaluateCandidate, useScreeningContext } from './ai.api';
import { AiDisabledBanner } from './AiDisabledBanner';
import { Card, CardHeader, CardBody } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { LoadingState, ErrorState, Spinner } from '../../components/ui/Feedback';
import { useToast } from '../../components/ui/Toast';
import type { CandidateEvaluation } from '../../types';

export function ScreeningPage() {
  const toast = useToast();
  const status = useAiStatus();
  const enabled = status.data?.enabled ?? false;
  const ctx = useScreeningContext();
  const evaluate = useEvaluateCandidate();
  const [result, setResult] = useState<CandidateEvaluation | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  const runEvaluate = async (candidateId: string) => {
    setActiveId(candidateId);
    setResult(null);
    try {
      const res = await evaluate.mutateAsync(candidateId);
      setResult(res);
    } catch (err) {
      toast.error(err);
    } finally {
      setActiveId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-800">Resume screening</h2>
        <p className="text-sm text-slate-500">
          Evaluate each candidate against the job requirements. Every “supported” claim is verified against the actual
          resume text.
        </p>
      </div>

      {!enabled && <AiDisabledBanner feature="Resume evaluation" />}

      {ctx.isLoading ? (
        <LoadingState />
      ) : ctx.error ? (
        <ErrorState error={ctx.error} onRetry={ctx.refetch} />
      ) : ctx.data ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* JD + candidates */}
          <div className="space-y-5">
            <Card>
              <CardHeader title="Job requirements" subtitle={ctx.data.jobDescription.fileName} />
              <CardBody>
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {ctx.data.jobDescription.requirements.map((r, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-slate-400">{i + 1}.</span>
                      {r}
                    </li>
                  ))}
                </ul>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Candidates" subtitle={`${ctx.data.candidates.length} resumes`} />
              <CardBody className="space-y-2">
                {ctx.data.candidates.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{c.name}</p>
                      <p className="text-xs text-slate-500">{c.fileName}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!enabled || (evaluate.isPending && activeId === c.id)}
                      loading={evaluate.isPending && activeId === c.id}
                      onClick={() => runEvaluate(c.id)}
                    >
                      <FileSearch className="h-3.5 w-3.5" /> Evaluate
                    </Button>
                  </div>
                ))}
              </CardBody>
            </Card>
          </div>

          {/* Result matrix */}
          <div className="lg:col-span-2">
            <Card className="min-h-[300px]">
              <CardHeader title="Evaluation" subtitle={result ? result.candidateName : 'Select a candidate to evaluate'} />
              <CardBody>
                {evaluate.isPending ? (
                  <div className="flex items-center gap-2 py-12 text-sm text-slate-500">
                    <Spinner /> Evaluating against the resume…
                  </div>
                ) : !result ? (
                  <p className="py-12 text-center text-sm text-slate-500">
                    Pick a candidate and click <b>Evaluate</b> to see the requirement-by-requirement match.
                  </p>
                ) : (
                  <div>
                    <div className="mb-4">
                      <Badge tone="blue">
                        {result.supportedCount} / {result.totalRequirements} requirements supported
                      </Badge>
                    </div>
                    <ul className="space-y-3">
                      {result.requirements.map((r, i) => (
                        <li key={i} className="rounded-lg border border-slate-100 p-3">
                          <div className="flex items-start gap-2">
                            {r.supported ? (
                              <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
                            ) : (
                              <X className="mt-0.5 h-4 w-4 flex-shrink-0 text-red-500" />
                            )}
                            <div className="flex-1">
                              <p className="text-sm text-slate-800">{r.requirement}</p>
                              {r.supported && r.evidence ? (
                                <p className="mt-1 flex gap-1.5 text-xs italic text-slate-600">
                                  <Quote className="h-3.5 w-3.5 flex-shrink-0 text-slate-300" />
                                  {r.evidence}
                                </p>
                              ) : (
                                <p className="mt-1 text-xs text-slate-400">Supporting evidence not found.</p>
                              )}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
