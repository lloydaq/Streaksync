import { ChevronLeft, ChevronRight } from 'lucide-react';
import Card from '../ui/Card.jsx';
import HeatmapGrid, { HeatmapSkeleton } from './HeatmapGrid.jsx';
import HeatmapLegend from './HeatmapLegend.jsx';
import { ErrorMessage } from '../ui/Feedback.jsx';

// Composition: Card + year navigation + grid + legend. The parent owns the year in the URL.
export default function YearHeatmap({ year, thisYear, today, query, onYearChange, title }) {
  const { data, error, loading, reload } = query;
  const heatmap = data?.heatmap;

  return (
    <Card
      title={title ?? `Your ${year}`}
      meta={heatmap ? `Active on ${heatmap.activeDays} of ${heatmap.daysSoFar} days` : null}
      action={
        <div className="-mr-2 flex items-center" role="group" aria-label="Choose year">
          <button onClick={() => onYearChange(year - 1)} className="btn btn-icon" aria-label={`Show ${year - 1}`}>
            <ChevronLeft size={18} />
          </button>
          <span className="num w-12 text-center text-sm font-medium" aria-live="polite">{year}</span>
          <button onClick={() => onYearChange(year + 1)} disabled={year >= thisYear} className="btn btn-icon" aria-label={`Show ${year + 1}`}>
            <ChevronRight size={18} />
          </button>
        </div>
      }
    >
      {loading && !heatmap ? (
        <>
          <HeatmapSkeleton />
          <div className="mt-4 flex justify-end gap-1" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => <span key={i} className="skeleton size-3 rounded-[3px]" />)}
          </div>
        </>
      ) : error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : (
        <>
          <HeatmapGrid heatmap={heatmap} today={today} />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-faint">Each square is one day, shaded by the share of habits done. Hover a day for details.</p>
            <HeatmapLegend showFreeze={heatmap.frozenDays?.length > 0} />
          </div>
        </>
      )}
    </Card>
  );
}
