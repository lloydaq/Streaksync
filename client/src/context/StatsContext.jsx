// Today's numbers (streak, freezes, what is due) are shown in the sidebar on every page and in
// several panels on Today. One query here feeds them all; call reload() after a change.
import { createContext, useContext } from 'react';
import { useQuery } from '../hooks/useQuery.js';

const StatsContext = createContext(null);

const STATS = `query stats {
  dashboard { today doneToday scheduledToday currentStreak longestStreak freezes }
  challengeList(status: ACTIVE) {
    id title durationDays daysLeft participantCount myProgress
    participants { progressDays doneToday user { id login name avatarUrl } }
  }
}`;

export function StatsProvider({ children }) {
  const stats = useQuery(STATS);
  return <StatsContext.Provider value={stats}>{children}</StatsContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useStats = () => useContext(StatsContext);
