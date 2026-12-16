import React from 'react';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';

interface VacancyMeterProps {
  vacant: number;
  total: number;
  className?: string;
}

/** Vacant beds in words, with a bar that shows the vacant share. */
export const VacancyMeter: React.FC<VacancyMeterProps> = ({ vacant, total, className }) => (
  <div className={cn('text-sm', className)}>
    <p>
      <span className="font-semibold">{formatNumber(vacant)}</span>
      <span className="text-muted-foreground"> of {formatNumber(total)} vacant</span>
    </p>
    <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border-strong">
      <div
        className="h-full rounded-full bg-accent-brand"
        style={{ width: `${total > 0 ? (vacant / total) * 100 : 0}%` }}
      />
    </div>
  </div>
);
