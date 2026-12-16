import { useId, useRef, type FC, type KeyboardEvent, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface ContinuousTabItem {
  id: string;
  label: string;
}

interface ContinuousTabsProps {
  /** Accessible name of the tab list. */
  label: string;
  tabs: ContinuousTabItem[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
  panelClassName?: string;
  /** Content of the selected tab. */
  children: ReactNode;
}

export const ContinuousTabs: FC<ContinuousTabsProps> = ({
  label,
  tabs,
  value,
  onChange,
  className,
  panelClassName,
  children,
}) => {
  const groupId = useId();
  const listRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = (e: KeyboardEvent) => {
    const current = tabs.findIndex((tab) => tab.id === value);
    const next = {
      ArrowRight: (current + 1) % tabs.length,
      ArrowLeft: (current - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onChange(tabs[next].id);
    listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div className={className}>
      <div className="-mx-1 overflow-x-auto px-1 py-1">
        <div
          ref={listRef}
          role="tablist"
          aria-label={label}
          onKeyDown={handleKeyDown}
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted p-1"
        >
          {tabs.map((tab) => {
            const isActive = value === tab.id;
            return (
              <button
                key={tab.id}
                id={`${groupId}-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`${groupId}-panel`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onChange(tab.id)}
                className="relative min-h-10 rounded-md px-3.5 text-sm font-medium whitespace-nowrap"
              >
                {isActive && (
                  <motion.span
                    layoutId={`tab-pill-${groupId}`}
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                    className="absolute inset-0 rounded-md border border-border-strong bg-background"
                  />
                )}
                <span
                  className={cn(
                    'relative transition-colors duration-150',
                    isActive ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div
        id={`${groupId}-panel`}
        role="tabpanel"
        aria-labelledby={`${groupId}-${value}`}
        tabIndex={-1}
        className={panelClassName}
      >
        {children}
      </div>
    </div>
  );
};
