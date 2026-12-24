import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Palmtree } from 'lucide-react';
import { apiGet } from '../../lib/api';
import { Card, CardHeader, CardBody } from '../../components/ui/Card';
import { Input } from '../../components/ui/Field';
import { LoadingState, ErrorState, EmptyState } from '../../components/ui/Feedback';
import type { Holiday } from '../../types';

export function HolidaysPage() {
  const [year, setYear] = useState(new Date().getUTCFullYear());
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['holidays', year],
    queryFn: () => apiGet<{ holidays: Holiday[] }>('/holidays', { year }),
  });

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold text-slate-800">Holidays</h2>
      <Card>
        <CardHeader
          title="Company holidays"
          subtitle="These days are excluded from leave working-day calculations"
          action={<Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-28" />}
        />
        <CardBody className="p-0">
          {isLoading ? (
            <LoadingState />
          ) : error ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : !data?.holidays.length ? (
            <EmptyState title="No holidays" description={`No holidays configured for ${year}.`} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.holidays.map((h) => (
                <li key={h.id} className="flex items-center gap-3 px-5 py-3">
                  <Palmtree className="h-4 w-4 text-emerald-500" />
                  <span className="flex-1 text-sm font-medium text-slate-700">{h.name}</span>
                  <span className="text-sm text-slate-500">
                    {new Date(h.date + 'T00:00:00Z').toLocaleDateString('en', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                      timeZone: 'UTC',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
