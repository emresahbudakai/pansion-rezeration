import { QueryClient } from '@tanstack/react-query';

import { invalidateStays } from './keys';

test('invalidateStays covers availability results of the pension only', async () => {
  const qc = new QueryClient();
  qc.setQueryData(['availability', 'p-1', '2026-12-05', '2026-12-06', 2], { rooms: [] });
  qc.setQueryData(['availability', 'p-2', '2026-12-05', '2026-12-06', 2], { rooms: [] });
  await invalidateStays(qc, 'p-1');
  expect(qc.getQueryState(['availability', 'p-1', '2026-12-05', '2026-12-06', 2])?.isInvalidated).toBe(true);
  expect(qc.getQueryState(['availability', 'p-2', '2026-12-05', '2026-12-06', 2])?.isInvalidated).toBe(false);
  qc.clear();
});
