import { useEffect, useId, useMemo, useState, type FC, type KeyboardEvent, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { Dialog } from '../common/Dialog';

export interface CommandItem {
  id: string;
  title: string;
  subtitle?: string;
  section: string;
  icon: ReactNode;
  action: () => void;
}

interface CommandSearchProps {
  items: CommandItem[];
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export const CommandSearch: FC<CommandSearchProps> = ({ items, isOpen, onOpenChange }) => {
  const location = useLocation();

  useEffect(() => {
    onOpenChange(false);
  }, [location.pathname, onOpenChange]);

  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      const inDialog = Boolean(document.querySelector('dialog[open]'));
      const inEditable = (e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]');
      const isShortcut = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
      if (isShortcut || (e.key === '/' && !inEditable)) {
        e.preventDefault();
        if (!inDialog) onOpenChange(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onOpenChange]);

  return (
    <Dialog
      isOpen={isOpen}
      onClose={() => onOpenChange(false)}
      label="Search the portal"
      className="dialog-top"
      style={{ maxWidth: '500px' }}
    >
      <CommandPalette items={items} onDone={() => onOpenChange(false)} />
    </Dialog>
  );
};

const CommandPalette: FC<{ items: CommandItem[]; onDone: () => void }> = ({ items, onDone }) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listId = useId();

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => `${item.title} ${item.subtitle ?? ''} ${item.section}`.toLowerCase().includes(q));
  }, [query, items]);

  const run = (item: CommandItem) => {
    onDone();
    item.action();
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (matches.length === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      const next = (activeIndex + step + matches.length) % matches.length;
      setActiveIndex(next);
      document.getElementById(`${listId}-${matches[next].id}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(matches[activeIndex]);
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-border px-4">
        <Search size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          data-autofocus
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={matches[activeIndex] ? `${listId}-${matches[activeIndex].id}` : undefined}
          aria-label="Search pages, hostels and tools"
          placeholder="Search pages, hostels and tools"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="min-h-14 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </div>
      <div id={listId} role="listbox" aria-label="Results" className="max-h-[min(22rem,60dvh)] overflow-y-auto p-2">
        {matches.length === 0 && (
          <p className="px-3 py-8 text-center text-sm text-muted-foreground">
            Nothing matches "{query}". Try a hostel code such as BH-1.
          </p>
        )}
        {matches.map((item, index) => (
          <div key={item.id}>
            {item.section !== matches[index - 1]?.section && (
              <p className="px-3 pt-3 pb-1 text-[0.8125rem] font-medium text-muted-foreground">{item.section}</p>
            )}
            <div
              id={`${listId}-${item.id}`}
              role="option"
              aria-selected={index === activeIndex}
              onMouseMove={() => setActiveIndex(index)}
              onClick={() => run(item)}
              className={cn(
                'flex min-h-12 cursor-pointer items-center gap-3 rounded-md px-3 py-2',
                index === activeIndex && 'bg-muted',
              )}
            >
              <span className="shrink-0 text-muted-foreground" aria-hidden="true">
                {item.icon}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.title}</span>
                {item.subtitle && (
                  <span className="block truncate text-[0.8125rem] text-muted-foreground">{item.subtitle}</span>
                )}
              </span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
};
