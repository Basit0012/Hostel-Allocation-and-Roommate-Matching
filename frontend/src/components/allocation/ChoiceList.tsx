import React from 'react';
import type { ApplicationChoiceItem } from '../../types/application';
import { plural, shortHostelName } from '@/lib/format';

/** Submitted choices in the order the student ranked them. */
export const ChoiceList: React.FC<{ choices: ApplicationChoiceItem[] }> = ({ choices }) => (
  <ol className="divide-y divide-border rounded-lg border border-border bg-background">
    {choices.map((choice) => (
      <li key={choice.id} className="flex items-center gap-3.5 px-4 py-3">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-bold text-accent-text tabular-nums">
          <span className="sr-only">Choice </span>
          {choice.priority}
        </span>
        <div className="min-w-0">
          <p className="font-semibold">
            {choice.hostel_code}
            {choice.room ? `, room ${choice.room.room_number}` : ', any available room'}
          </p>
          <p className="truncate text-sm text-muted-foreground">
            {shortHostelName(choice.hostel_name)}
            {choice.room && `, ${plural(choice.room.capacity, 'bed')}, ${choice.room.is_ac ? 'AC' : 'cooler'}`}
          </p>
        </div>
      </li>
    ))}
  </ol>
);
