import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { ApiError } from '@/api/errors';

import { invalidateStays, stayKey } from './keys';

/**
 * Stay write. Success refreshes every stay-related query. `409 STAY_CHANGED` is never retried:
 * the stay is re-read and the error stays on the mutation so the form keeps what the user typed.
 */
export function useStayMutation<TVars, TData>(
  fn: (vars: TVars) => Promise<TData>,
  opts: { pensionId: string; stayId?: string },
): UseMutationResult<TData, Error, TVars> {
  const qc = useQueryClient();
  return useMutation<TData, Error, TVars>({
    mutationFn: fn,
    retry: false,
    // Not returned: TanStack would await it, and navigation would wait for every mounted tab to refetch.
    onSuccess: () => {
      void invalidateStays(qc, opts.pensionId);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'STAY_CHANGED' && opts.stayId) {
        void qc.invalidateQueries({ queryKey: stayKey(opts.pensionId, opts.stayId) });
      }
    },
  });
}
