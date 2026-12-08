import { router, useNavigation } from 'expo-router';
import { type Click, isModifiedClick } from './modified-click';

type Press = Click & { preventDefault(): void };

/**
 * The press handler of a link to Week. The first visit follows the link, so Week opens on top of
 * Today. From a day opened out of Week, Week is already underneath: go back to it rather than push
 * a second copy. Decided at press time, because the stack changes without re-rendering the link.
 */
export function useReuseWeek() {
  const navigation = useNavigation();
  return (event: Press) => {
    if (isModifiedClick(event)) return;
    if (!navigation.getState()?.routes.some((route) => route.name === 'week')) return;
    event.preventDefault();
    router.dismissTo('/week');
  };
}
