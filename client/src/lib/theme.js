// The React side of public/theme.js, which owns the stored choice and <html data-theme>.
import { useSyncExternalStore } from 'react';

const store = () => window.streakTheme;
const subscribe = (fn) => store().subscribe(fn);

// { choice: 'dark' | 'light' | 'system', theme: what is showing now, setTheme }
export function useTheme() {
  const choice = useSyncExternalStore(subscribe, () => store().get());
  const theme = useSyncExternalStore(subscribe, () => store().resolved());
  return { choice, theme, setTheme: (next) => store().set(next) };
}
