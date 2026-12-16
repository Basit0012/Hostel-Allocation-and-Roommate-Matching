import React from 'react';
import type { BedDetail } from '../../types/hostel';

export type PlanBed = Pick<BedDetail, 'id' | 'identifier' | 'status'> & { status_display?: string };

/** Beds for a room that is only an example, all of them free. */
export const exampleBeds = (count: number): PlanBed[] =>
  Array.from({ length: count }, (_, i) => ({ id: i, identifier: String.fromCharCode(65 + i), status: 'VACANT' }));

const WIDTH = 300;
const HEIGHT = 150;
const WALL = 5;
const BED = { width: 36, height: 54 };

interface RoomPlanProps {
  beds: PlanBed[];
  /** Adds the drawing of the washroom in the corner. */
  attachedWashroom?: boolean;
  className?: string;
}

/**
 * A room from above, with one bed for each place. Free beds are marigold; the others are
 * outlined and crossed, so the difference does not rest on colour. Not to scale.
 */
export const RoomPlan: React.FC<RoomPlanProps> = ({ beds, attachedWashroom = false, className }) => {
  const top = Math.ceil(beds.length / 2);
  const washroom = attachedWashroom ? 58 : 0;
  const left = WALL + 12;

  const position = (index: number) => {
    const isTop = index < top;
    const inRow = isTop ? index : index - top;
    // The washroom takes the top right corner and the door the right end of the bottom wall.
    const room = WIDTH - left * 2 - (isTop ? washroom : 56);
    const step = Math.min(96, room / Math.max(1, isTop ? top : beds.length - top));
    return { x: left + inRow * step, y: isTop ? WALL + 3 : HEIGHT - WALL - 3 - BED.height, isTop, hasDesk: step >= 72 };
  };

  return (
    <div className={className}>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block h-auto w-full" aria-hidden="true">
        <rect
          x={WALL / 2}
          y={WALL / 2}
          width={WIDTH - WALL}
          height={HEIGHT - WALL}
          strokeWidth={WALL}
          className="fill-muted stroke-foreground"
        />
        {washroom > 0 && (
          <g>
            <path
              d={`M${WIDTH - WALL - washroom} ${WALL}v34m0 14v6h${washroom}`}
              strokeWidth="3"
              className="fill-none stroke-foreground"
            />
            <circle cx={WIDTH - WALL - 18} cy={WALL + 20} r="7" strokeWidth="2" className="fill-background stroke-control" />
          </g>
        )}
        {/* Door and its swing */}
        <path d={`M${WIDTH - 52} ${HEIGHT - WALL / 2}h34`} strokeWidth={WALL + 1} className="stroke-muted" />
        <path
          d={`M${WIDTH - 18} ${HEIGHT - WALL}v-34a34 34 0 0 0 -34 34`}
          strokeWidth="1.500"
          className="fill-none stroke-control"
        />
        {beds.map((bed, index) => {
          const { x, y, isTop, hasDesk } = position(index);
          const isVacant = bed.status === 'VACANT';
          return (
            <g key={bed.id} transform={`translate(${x} ${y})`}>
              <rect
                width={BED.width}
                height={BED.height}
                rx="4"
                strokeWidth="2"
                className={isVacant ? 'fill-campus-accent stroke-[#0D0D10]' : 'fill-background stroke-control'}
              />
              <rect
                x="6"
                y={isTop ? 5 : BED.height - 15}
                width={BED.width - 12}
                height="10"
                rx="3"
                className={isVacant ? 'fill-white' : 'fill-muted'}
              />
              {/* Desk and chair beside the bed, where the room has space for them */}
              {hasDesk && (
                <g strokeWidth="1.500" className="fill-background stroke-control">
                  <rect x={BED.width + 6} y={isTop ? 0 : BED.height - 18} width="26" height="18" rx="2" />
                  <circle cx={BED.width + 19} cy={isTop ? 27 : BED.height - 27} r="6" />
                </g>
              )}
              {!isVacant && <path d="M6 20l24 18M30 20L6 38" strokeWidth="2" className="stroke-control" />}
              {isVacant && (
                <text
                  x={BED.width / 2}
                  y={isTop ? 41 : 25}
                  textAnchor="middle"
                  className="fill-[#0D0D10] text-[18px] font-bold"
                >
                  {bed.identifier}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {beds.some((bed) => bed.status_display) && (
        <ul aria-label="Beds" className="sr-only">
          {beds.map((bed) => (
            <li key={bed.id}>
              {bed.identifier}, {bed.status_display}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
