import { useSyncExternalStore } from 'react';

// True while the media query matches, and re-renders when that changes (rotating a tablet,
// resizing a window). Used where the layout itself changes shape, not just its sizes.
export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
