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
          className="inline-flex min-w-full items-end gap-6 border-b-2 border-border"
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
                className="relative -mb-0.5 min-h-12 text-base whitespace-nowrap"
              >
                {isActive && (
                  <motion.span
                    layoutId={`tab-bar-${groupId}`}
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                    className="absolute inset-x-0 bottom-0 h-1 bg-accent-brand"
                  />
                )}
                <span
                  className={cn(
                    'relative transition-colors duration-150',
                    isActive ? 'font-bold text-foreground' : 'text-muted-foreground hover:text-foreground',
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
