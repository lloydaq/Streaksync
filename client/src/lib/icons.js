import { Target, Code, BookOpen, Dumbbell, Droplet, Moon, Briefcase, Music, PenLine, Footprints, Flame, GitCommitHorizontal } from 'lucide-react';

// Habit icon names stored in MongoDB -> icon components. Same list as the server's ICONS.
export const ICONS = {
  target: Target, code: Code, book: BookOpen, dumbbell: Dumbbell, droplet: Droplet, moon: Moon,
  briefcase: Briefcase, music: Music, pen: PenLine, run: Footprints, flame: Flame, github: GitCommitHorizontal,
};
export const ICON_NAMES = Object.keys(ICONS).filter((n) => n !== 'github');
export const iconFor = (name) => ICONS[name] ?? Target;
