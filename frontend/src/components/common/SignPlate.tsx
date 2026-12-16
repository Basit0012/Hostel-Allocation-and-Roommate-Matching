import React from 'react';
import { cn } from '@/lib/utils';

/** A hostel code as a campus sign: the letters small, the number large. */
export const SignPlate: React.FC<{ code: string; className?: string }> = ({ code, className }) => {
  const [letters, number] = code.includes('-') ? code.split('-') : ['', code];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 flex-col justify-between rounded-lg bg-campus p-2.5 text-campus-foreground',
        'size-20 sm:size-24 sm:p-3',
        className,
      )}
    >
      <span className="sr-only">{code}</span>
      <span aria-hidden="true" className="text-base leading-none font-bold text-campus-accent">
        {letters}
      </span>
      <span aria-hidden="true" className="sign-type text-5xl leading-[0.75]! sm:text-6xl">
        {number}
      </span>
    </span>
  );
};
