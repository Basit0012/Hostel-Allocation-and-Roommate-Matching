import React from 'react';
import type { BedDetail } from '../../types/hostel';
import { cn } from '@/lib/utils';

/** Beds by letter. Vacant beds are solid; the others are dashed and struck through. */
export const BedIndicator: React.FC<{ beds: BedDetail[] }> = ({ beds }) => (
  <ul aria-label="Beds" className="flex flex-wrap gap-1.5">
    {beds.map((bed) => (
      <li
        key={bed.id}
        title={`Bed ${bed.identifier}: ${bed.status_display}`}
        className={cn(
          'inline-flex size-8 items-center justify-center rounded-sm border text-[0.8125rem] font-semibold',
          bed.status === 'VACANT'
            ? 'border-accent-text/50 bg-accent-soft text-accent-text'
            : 'border-dashed border-control text-muted-foreground line-through',
        )}
      >
        {bed.identifier}
        <span className="sr-only">, {bed.status_display}</span>
      </li>
    ))}
  </ul>
);
