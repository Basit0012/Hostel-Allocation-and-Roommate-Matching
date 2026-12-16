import { useId, useState, type FC, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface AccordionItemData {
  id: string;
  title: string;
  content: ReactNode;
}

interface CardSplitAccordionProps {
  items: AccordionItemData[];
  defaultOpenId?: string | null;
  className?: string;
}

export const CardSplitAccordion: FC<CardSplitAccordionProps> = ({ items, defaultOpenId = null, className }) => {
  const [openId, setOpenId] = useState<string | null>(defaultOpenId);
  const groupId = useId();

  return (
    <ul className={cn('divide-y divide-border border-y-2 border-y-foreground', className)}>
      {items.map((item) => {
        const isOpen = openId === item.id;
        return (
          <li key={item.id}>
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`${groupId}-${item.id}`}
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="flex min-h-14 w-full items-center justify-between gap-3 py-3.5 text-left text-lg font-bold transition-colors hover:text-accent-text"
              >
                {item.title}
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={cn('shrink-0 text-muted-foreground transition-transform duration-200', isOpen && 'rotate-180')}
                />
              </button>
            </h3>
            <motion.div
              id={`${groupId}-${item.id}`}
              initial={false}
              animate={{ height: isOpen ? 'auto' : 0, opacity: isOpen ? 1 : 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
              inert={!isOpen}
            >
              <div className="max-w-[65ch] pb-5 text-muted-foreground">{item.content}</div>
            </motion.div>
          </li>
        );
      })}
    </ul>
  );
};
