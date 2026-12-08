import { router, useNavigation } from 'expo-router';

type Press = {
  preventDefault(): void;
  // Set by a browser click; absent on the phone.
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
};

/**
 * The press handler of a link to Week. The first visit follows the link, so Week opens on top of
 * Today. From a day opened out of Week, Week is already underneath: go back to it rather than push
 * a second copy. Decided at press time, because the stack changes without re-rendering the link.
 */
export function useReuseWeek() {
  const navigation = useNavigation();
  return (event: Press) => {
    // A modified click opens a new browser tab and belongs to the browser.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button) return;
    if (!navigation.getState()?.routes.some((route) => route.name === 'week')) return;
    event.preventDefault();
    router.dismissTo('/week');
  };
}
