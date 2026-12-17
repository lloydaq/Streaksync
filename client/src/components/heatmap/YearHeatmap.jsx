import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import Card from '../ui/Card.jsx';
import HeatmapGrid from './HeatmapGrid.jsx';
import HeatmapLegend from './HeatmapLegend.jsx';
import { Spinner, ErrorMessage } from '../ui/Feedback.jsx';

// Composition: Card + year navigation + grid + legend. The parent owns the year in the URL.
export default function YearHeatmap({ year, thisYear, today, query, onYearChange }) {
  const { data, error, loading, reload } = query;
  const heatmap = data?.heatmap;
  return (
    <Card
      title="Year heatmap"
      icon={CalendarDays}
      action={
        <div className="flex items-center gap-1 text-sm">
          <button onClick={() => onYearChange(year - 1)} className="rounded p-1 text-muted hover:text-fg" aria-label="Previous year">
            <ChevronLeft size={18} />
          </button>
          <span className="w-12 text-center font-medium">{year}</span>
          <button
            onClick={() => onYearChange(year + 1)} disabled={year >= thisYear}
            className="rounded p-1 text-muted hover:text-fg disabled:opacity-30" aria-label="Next year"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      }
    >
      {loading && !heatmap ? (
        <Spinner label="Loading the heatmap" />
      ) : error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : (
        <>
          <HeatmapGrid heatmap={heatmap} today={today} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">
              Active on <span className="font-medium text-fg">{heatmap.activeDays}</span> of {heatmap.daysSoFar} days
            </p>
            <HeatmapLegend />
          </div>
        </>
      )}
    </Card>
  );
}
