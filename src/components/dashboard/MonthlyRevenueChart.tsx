import { cn, formatINR } from '../../lib/utils';

export interface MonthlyRevenueDatum {
  monthKey: string;
  label: string;
  revenue: number;
}

interface MonthlyRevenueChartProps {
  data: MonthlyRevenueDatum[];
}

export function MonthlyRevenueChart({ data }: MonthlyRevenueChartProps) {
  const maxRevenue = data.reduce((max, item) => Math.max(max, item.revenue), 0);

  if (maxRevenue === 0) {
    return (
      <div className="rounded-md border border-border p-10 text-center">
        <p className="text-sm font-medium text-foreground">No revenue recorded in the last 6 months</p>
        <p className="text-xs text-muted-foreground mt-1">
          Non-voided membership payments will appear in this monthly breakdown.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        {/* Subtle horizontal reference lines */}
        <div
          className="pointer-events-none absolute inset-x-0 top-8 bottom-2 flex flex-col justify-between"
          aria-hidden="true"
        >
          <div className="border-t border-dashed border-white/10" />
          <div className="border-t border-dashed border-white/10" />
          <div className="border-t border-dashed border-white/10" />
        </div>

        <div
          className="relative grid grid-cols-6 gap-2 sm:gap-4 items-end h-60 pt-8 pb-2 px-1 border-b border-border"
          role="img"
          aria-label="Monthly revenue bar chart for the last 6 months"
        >
          {data.map((item, idx) => {
            const isCurrentMonth = idx === data.length - 1;
            const heightPercent = maxRevenue > 0 ? Math.round((item.revenue / maxRevenue) * 100) : 0;
            const barHeight = item.revenue > 0 ? Math.max(heightPercent, 7) : 2;

            return (
              <div
                key={item.monthKey}
                className="flex flex-col items-center justify-end h-full gap-2 group"
              >
                <span
                  className={cn(
                    'text-[11px] sm:text-xs font-mono tabular-nums text-center truncate max-w-full transition-colors',
                    item.revenue > 0
                      ? isCurrentMonth
                        ? 'font-semibold text-orange-400'
                        : 'font-medium text-slate-200'
                      : 'text-slate-500',
                  )}
                >
                  {item.revenue > 0 ? formatINR(item.revenue) : '₹0'}
                </span>
                <div className="w-full max-w-[54px] flex-1 flex items-end justify-center">
                  <div
                    style={{ height: `${barHeight}%` }}
                    title={`${item.label}: ${formatINR(item.revenue)}`}
                    className={cn(
                      'w-full rounded-t-md transition-all duration-150',
                      item.revenue > 0
                        ? isCurrentMonth
                          ? 'bg-orange-500 group-hover:bg-orange-400 shadow-[0_0_20px_-4px_rgba(249,115,22,0.45)]'
                          : 'bg-slate-600 group-hover:bg-slate-500'
                        : 'bg-slate-800',
                    )}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-6 gap-2 sm:gap-4 px-1">
        {data.map((item, idx) => {
          const isCurrentMonth = idx === data.length - 1;
          return (
            <div
              key={item.monthKey}
              className={cn(
                'text-center text-xs tabular-nums truncate',
                isCurrentMonth ? 'font-semibold text-orange-400' : 'font-medium text-muted-foreground',
              )}
            >
              {item.label}
            </div>
          );
        })}
      </div>
    </div>
  );
}
