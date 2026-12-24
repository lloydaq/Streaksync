import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme.js';

// One tap between light and dark. Settings also offers "System".
export default function ThemeToggle({ className = '', size = 17 }) {
  const { theme, setTheme } = useTheme();
  const next = theme === 'light' ? 'dark' : 'light';
  const label = `Switch to ${next} theme`;
  const Icon = theme === 'light' ? Moon : Sun;
  return (
    <button type="button" onClick={() => setTheme(next)} className={`btn btn-icon ${className}`} aria-label={label} title={label}>
      <Icon size={size} aria-hidden />
    </button>
  );
}
