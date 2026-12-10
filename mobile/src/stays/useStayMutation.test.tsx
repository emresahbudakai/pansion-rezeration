import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ApiError } from '@/api/errors';

import { guestKey, guestSearchKey, occupancyKey, stayKey, todayKey } from './keys';
import { useStayMutation } from './useStayMutation';

const PID = 'p-1';

function setup(stayId = 's-1') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity, retry: 3 } } });
  const fetches: Record<string, jest.Mock> = {};
  const keys = {
    occupancy: occupancyKey(PID, '2026-12-05'),
    today: todayKey(PID),
    stay: stayKey(PID, stayId),
    guest: guestKey(PID, 'g-1'),
    search: guestSearchKey(PID, 'fat'),
  };
  for (const name of Object.keys(keys)) fetches[name] = jest.fn().mockResolvedValue(name);

  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;

  function useAll(fn: () => Promise<string>) {
    for (const [name, queryKey] of Object.entries(keys)) {
      // eslint-disable-next-line react-hooks/rules-of-hooks -- fixed-length list, order never changes
      useQuery({ queryKey, queryFn: () => fetches[name]() });
    }
    return useStayMutation(fn, { pensionId: PID, stayId });
  }
  return { wrapper, fetches, useAll };
}

const changed = () =>
  new ApiError({ kind: 'http', status: 409, code: 'STAY_CHANGED', problem: { code: 'STAY_CHANGED' } });

test('STAY_CHANGED refetches the stay and keeps the error', async () => {
  const { wrapper, fetches, useAll } = setup();
  const fn = jest.fn().mockRejectedValue(changed());
  const { result } = await renderHook(() => useAll(fn), { wrapper });
  await waitFor(() => expect(fetches.stay).toHaveBeenCalledTimes(1));

  await act(async () => {
    await result.current.mutateAsync(undefined as never).catch(() => undefined);
  });

  await waitFor(() => expect(fetches.stay).toHaveBeenCalledTimes(2));
  // The hook re-renders with the error a moment after the refetch starts.
  await waitFor(() => expect((result.current.error as ApiError | null)?.code).toBe('STAY_CHANGED'));
  expect(fn).toHaveBeenCalledTimes(1); // no automatic retry
  expect(fetches.occupancy).toHaveBeenCalledTimes(1); // only the stay is re-read
});

test('success invalidates occupancy today stay and guests', async () => {
  const { wrapper, fetches, useAll } = setup();
  const fn = jest.fn().mockResolvedValue('ok');
  const { result } = await renderHook(() => useAll(fn), { wrapper });
  await waitFor(() => expect(fetches.search).toHaveBeenCalledTimes(1));

  await act(async () => {
    await result.current.mutateAsync(undefined as never);
  });

  for (const name of ['occupancy', 'today', 'stay', 'guest', 'search']) {
    await waitFor(() => expect(fetches[name]).toHaveBeenCalledTimes(2));
  }
});
