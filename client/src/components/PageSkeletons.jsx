// Whole-page placeholders, drawn with the same grid, panels and row heights as the pages they stand
// in for, so when the data lands the content fills in place instead of the layout jumping.
import { Skeleton } from './ui/Skeleton.jsx';
import { StatStrip } from './StatCard.jsx';

const range = (n) => Array.from({ length: n }, (_, i) => i);

function CardHead({ title = 'w-28', meta }) {
  return (
    <div className="mb-4 flex min-h-9 items-center gap-2">
      <Skeleton className={`h-5 ${title}`} />
      {meta && <Skeleton className={`h-4 ${meta}`} />}
    </div>
  );
}

function PageHead({ crumb = 'w-20', title = 'w-56', sub = 'w-80', pill = false, extra = null, children }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-sm:w-full sm:flex-1">
        <Skeleton className={`mb-3 h-4 ${crumb}`} />
        <div className="flex items-center gap-3">
          <Skeleton className={`h-7 ${title} max-w-[70%]`} />
          {pill && <Skeleton className="h-[22px] w-14 rounded-full" />}
        </div>
        <Skeleton className={`mt-2.5 h-4 ${sub} max-w-full`} />
        {extra}
      </div>
      {children}
    </header>
  );
}

export function ChallengeDetailSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading challenge" aria-busy="true">
      <PageHead
        pill
        sub="w-[420px]"
        extra={
          <>
            <Skeleton className="mt-2 h-4 w-40 sm:hidden" />
            <Skeleton className="mt-4 h-4 w-[520px] max-w-full" />
          </>
        }
      />
      <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-12">
        <section className="panel lg:col-span-8">
          <CardHead title="w-28" meta="w-32" />
          <ol className="-mx-3">
            {range(4).map((i) => (
              <li key={i} className="flex min-h-16 items-center gap-4 px-3 py-2">
                <Skeleton className="h-4 w-5" />
                <Skeleton className="size-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1">
                  <Skeleton className={`h-3.5 ${['w-32', 'w-40', 'w-28', 'w-36'][i]}`} />
                  <Skeleton className="mt-2.5 h-1 w-full max-w-80 rounded-full" />
                </div>
                <Skeleton className="hidden h-3.5 w-20 sm:block" />
                <Skeleton className="h-4 w-12" />
              </li>
            ))}
          </ol>
        </section>
        <div className="space-y-3.5 lg:col-span-4">
          <section className="panel">
            <CardHead title="w-28" />
            <Skeleton className="h-9 w-32" />
            <Skeleton className="mt-3 h-1.5 w-full rounded-full" />
            <Skeleton className="mt-2.5 h-3 w-20" />
          </section>
          <section className="panel">
            <CardHead title="w-32" />
            <Skeleton className="h-4 w-full" />
            <div className="mt-3 flex items-center gap-2">
              <Skeleton className="h-10 flex-1 rounded-xl" />
              <Skeleton className="h-10 w-20 rounded-full" />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export function HabitDetailSkeleton() {
  return (
    <div className="space-y-3.5" role="status" aria-label="Loading habit" aria-busy="true">
      <div className="pb-4">
        <PageHead title="w-48" sub="w-72">
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="h-9 w-20 rounded-full" />
          </div>
        </PageHead>
      </div>
      <StatStrip>
        {range(4).map((i) => (
          <div key={i} className="min-w-0 px-4 py-4 sm:px-5">
            <Skeleton className="h-4 w-24 max-w-full" />
            <Skeleton className="mt-2.5 h-6 w-16" />
            <Skeleton className="mt-2 h-3 w-28 max-w-full" />
          </div>
        ))}
      </StatStrip>
      <div className="grid grid-cols-1 items-start gap-3.5 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
        <section className="panel">
          <CardHead title="w-16" meta="w-40" />
          <Skeleton className="h-[128px] w-full rounded-xl" />
          <div className="mt-4 flex justify-end gap-1">
            {range(5).map((i) => <Skeleton key={i} className="size-3 rounded-[3px]" />)}
          </div>
        </section>
        <section className="panel">
          <CardHead title="w-28" />
          <Skeleton className="-mt-2 mb-4 h-4 w-44" />
          <div className="grid grid-cols-7 gap-2">
            {range(7).map((i) => (
              <div key={i} className="flex flex-col items-center gap-2">
                <Skeleton className="h-28 w-full max-w-10" />
                <Skeleton className="h-3 w-6" />
                <Skeleton className="h-3 w-7" />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

// The rows of the Challenges list, same grid as the real rows on phone and desktop.
export function ChallengeListSkeleton({ rows = 4 }) {
  return (
    <div className="panel p-2" role="status" aria-label="Loading challenges" aria-busy="true">
      <div className="hidden grid-cols-[minmax(0,1fr)_130px_70px_160px_90px_16px] gap-5 px-4 pb-2 pt-3 lg:grid" aria-hidden>
        {['w-16', 'w-10', 'w-14', 'w-24', 'w-10'].map((w, i) => <Skeleton key={i} className={`h-3 ${w} ${i === 2 ? 'justify-self-end' : ''}`} />)}
      </div>
      <ul>
        {range(rows).map((i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_130px_70px_160px_90px_16px] lg:gap-5">
            <div className="min-w-0">
              <Skeleton className={`h-4 ${['w-44', 'w-36', 'w-52', 'w-40'][i % 4]} max-w-full`} />
              <Skeleton className="mt-1.5 h-3 w-24" />
            </div>
            <div className="hidden lg:block">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-1.5 h-3 w-16" />
            </div>
            <Skeleton className="hidden h-3.5 w-6 justify-self-end lg:block" />
            <div className="col-span-2 row-start-2 lg:col-span-1 lg:row-start-auto">
              <div className="mb-1.5 flex justify-between">
                <Skeleton className="h-3 w-28 lg:hidden" />
                <Skeleton className="ml-auto h-3 w-20" />
              </div>
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
            <Skeleton className="h-[22px] w-14 justify-self-end rounded-full lg:justify-self-start" />
            <span className="hidden lg:block" />
          </li>
        ))}
      </ul>
    </div>
  );
}

// A couple of lines of text, for a short message that is loading.
export function TextSkeleton({ lines = 2, label = 'Loading' }) {
  return (
    <div className="space-y-2 py-1" role="status" aria-label={label} aria-busy="true">
      {range(lines).map((i) => <Skeleton key={i} className={`h-3.5 ${i === lines - 1 ? 'w-2/3' : 'w-full'}`} />)}
    </div>
  );
}
