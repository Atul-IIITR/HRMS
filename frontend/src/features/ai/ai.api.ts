import { useMutation, useQuery } from '@tanstack/react-query';
import { apiGet, apiSend } from '../../lib/api';
import type { AiStatus, CandidateEvaluation, PolicyAnswer, ScreeningContext } from '../../types';

export function useAiStatus() {
  return useQuery({
    queryKey: ['ai', 'status'],
    queryFn: () => apiGet<AiStatus>('/ai/status'),
    staleTime: 5 * 60_000,
  });
}

export function usePolicySuggestions(enabled: boolean) {
  return useQuery({
    queryKey: ['ai', 'policy', 'suggestions'],
    queryFn: () => apiGet<{ fileName: string; questions: string[] }>('/ai/policy/suggestions'),
    enabled,
    retry: false,
  });
}

export function useAskPolicy() {
  return useMutation({
    mutationFn: (question: string) => apiSend<PolicyAnswer>('post', '/ai/policy/ask', { question }),
  });
}

export function useScreeningContext() {
  return useQuery({
    queryKey: ['ai', 'screening', 'context'],
    queryFn: () => apiGet<ScreeningContext>('/ai/screening/candidates'),
    retry: false,
  });
}

export function useEvaluateCandidate() {
  return useMutation({
    mutationFn: (candidateId: string) => apiSend<CandidateEvaluation>('post', '/ai/screening/evaluate', { candidateId }),
  });
}
