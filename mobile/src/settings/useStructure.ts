import { useQuery } from '@tanstack/react-query';

import { useSession } from '@/session/SessionProvider';
import { fetchStructure, structureQueryKey } from '@/setup/structure';

/** The pension structure under the same key the setup screen invalidates. */
export function useStructure() {
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';
  const query = useQuery({
    queryKey: structureQueryKey(pensionId),
    queryFn: () => fetchStructure(pensionId),
    enabled: pensionId !== '',
  });
  return { pensionId, ...query };
}
