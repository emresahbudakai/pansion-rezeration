import { api } from '@/api/client';
import { unwrap } from '@/api/errors';

export const structureQueryKey = (pensionId: string) => ['structure', pensionId] as const;

export async function fetchStructure(pensionId: string) {
  return unwrap(await api.GET('/api/pensions/{pid}/structure', { params: { path: { pid: pensionId } } }));
}
