import { useMemo } from 'react';
import { areasInUse } from '../domain/features';
import { useApp } from '../state/app-state';

/** Which optional areas an active routine uses: the one rule (`src/domain/features.ts`). */
export function useAreas() {
  const { state } = useApp();
  return useMemo(() => areasInUse(state), [state]);
}
