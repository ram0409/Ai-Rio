/** Cards, headings and the loading, error and empty states used on every screen. */
import { AlertTriangle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';

export function Card({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return <section className={cn('glass min-w-0 rounded-2xl p-5', className)} {...props} />;
}

export function CardTitle({ children, icon: Icon, action }: { children: React.ReactNode; icon?: LucideIcon; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex min-h-9 items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        {Icon && <Icon className="size-4.5 text-indigo" aria-hidden />}
        {children}
      </h2>
      {action}
    </div>
  );
}

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-[65ch] text-sm text-muted">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="glass rounded-2xl p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="font-display mt-1 text-2xl font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(clamped)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-raised">
      <div className="h-full rounded-full bg-[linear-gradient(90deg,#3b9bff,#8b5cf6)] transition-[width] duration-700" style={{ width: `${clamped}%` }} />
    </div>
  );
}

export function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'good' | 'warn' | 'danger' | 'info'; children: React.ReactNode }) {
  const tones = {
    neutral: 'bg-raised text-muted',
    good: 'bg-good/13 text-good',
    warn: 'bg-warn/13 text-warn',
    danger: 'bg-danger/13 text-danger',
    info: 'bg-indigo/13 text-indigo',
  };
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold', tones[tone])}>{children}</span>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-raised', className)} />;
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-raised">
        <Icon className="size-5 text-indigo" aria-hidden />
      </span>
      <p className="font-display font-semibold">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}

interface QueryLike<T> {
  data: T | undefined;
  error: Error | null;
  isPending: boolean;
  refetch: () => unknown;
}

/** Renders the loading and error states of a query, then the data. */
export function Load<T>({ query, children, skeleton }: { query: QueryLike<T>; children: (data: T) => React.ReactNode; skeleton?: React.ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) {
    return (
      <Card className="flex flex-col items-center gap-3 py-10 text-center" role="alert">
        <AlertTriangle className="size-6 text-warn" aria-hidden />
        <p className="text-sm">{query.error.message}</p>
        <Button variant="secondary" size="sm" onClick={() => query.refetch()}>Try again</Button>
      </Card>
    );
  }
  return (
    <div aria-busy aria-label="Loading">
      {skeleton ?? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-36" /><Skeleton className="h-36" /><Skeleton className="h-64 sm:col-span-2" />
        </div>
      )}
    </div>
  );
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (page: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Newer</Button>
      <span className="text-muted">Page {page} of {pages}</span>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Older</Button>
    </nav>
  );
}
