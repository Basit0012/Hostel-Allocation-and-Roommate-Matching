import React from 'react';
import type { ApplicationChoiceItem } from '../../types/application';
import { plural, shortHostelName } from '@/lib/format';

/** Submitted choices in the order the student ranked them. */
export const ChoiceList: React.FC<{ choices: ApplicationChoiceItem[] }> = ({ choices }) => (
  <ol className="divide-y divide-border rounded-lg border border-border bg-background">
    {choices.map((choice) => (
      <li key={choice.id} className="flex items-center gap-3.5 px-4 py-3">
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-md bg-campus-accent text-2xl leading-none font-extrabold text-accent-ink">
          <span className="sr-only">Choice </span>
          {choice.priority}
        </span>
        <div className="min-w-0">
          <p className="text-lg leading-tight font-bold">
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
