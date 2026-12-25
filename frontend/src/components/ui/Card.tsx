import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('rounded-2xl border border-slate-200/80 bg-white shadow-sm shadow-slate-200/50', className)}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('px-5 py-4', className)}>{children}</div>;
}

/** Maps a text-color accent to a matching tinted icon-chip style. */
const ICON_CHIP: Record<string, string> = {
  'text-brand-600': 'bg-brand-50 text-brand-600',
  'text-emerald-600': 'bg-emerald-50 text-emerald-600',
  'text-red-600': 'bg-red-50 text-red-600',
  'text-amber-600': 'bg-amber-50 text-amber-600',
};

export function StatTile({
  label,
  value,
  hint,
  icon,
  accent = 'text-brand-600',
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  accent?: string;
}) {
  const chip = ICON_CHIP[accent] ?? ICON_CHIP['text-brand-600'];
  return (
    <Card className="p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-slate-200">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
        </div>
        {icon && (
          <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', chip)}>{icon}</span>
        )}
      </div>
      {hint && <p className="mt-2 text-xs text-slate-400">{hint}</p>}
    </Card>
  );
}
