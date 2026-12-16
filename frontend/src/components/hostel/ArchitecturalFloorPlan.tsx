import React, { useMemo, useState } from 'react';
import type { BedDetail, FloorRoomDetail } from '../../types/hostel';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '../common/Button';
import { EmptyState } from '../common/Feedback';
import { ChoiceGroup } from '../common/Field';

type Cooling = 'ALL' | 'AC' | 'COOLER';

interface ArchitecturalFloorPlanProps {
  floorLabel: string;
  blockName: string;
  rooms: FloorRoomDetail[];
  onSelectRoom: (room: FloorRoomDetail) => void;
}

const roomNumber = (room: FloorRoomDetail) => Number(room.room_number.match(/\d+$/)?.[0] ?? room.id);

/** Schematic floor: even rooms on one side of the corridor, odd rooms on the other. */
export const ArchitecturalFloorPlan: React.FC<ArchitecturalFloorPlanProps> = ({
  floorLabel,
  blockName,
  rooms,
  onSelectRoom,
}) => {
  const [capacity, setCapacity] = useState(0);
  const [cooling, setCooling] = useState<Cooling>('ALL');
  const [onlyVacant, setOnlyVacant] = useState(false);

  const capacities = useMemo(() => [...new Set(rooms.map((r) => r.capacity))].sort((a, b) => a - b), [rooms]);
  // A size chosen on another floor may not exist here.
  const activeCapacity = capacities.includes(capacity) ? capacity : 0;

  const matches = (room: FloorRoomDetail) =>
    (activeCapacity === 0 || room.capacity === activeCapacity) &&
    (cooling === 'ALL' || room.is_air_conditioned === (cooling === 'AC')) &&
    (!onlyVacant || room.vacant_beds_count > 0);

  const sorted = [...rooms].sort((a, b) => roomNumber(a) - roomNumber(b));
  const matchCount = rooms.filter(matches).length;

  const reset = () => {
    setCapacity(0);
    setCooling('ALL');
    setOnlyVacant(false);
  };

  const renderWing = (parity: number, door: 'top' | 'bottom') => (
    <ul
      aria-label={parity === 0 ? 'Even-numbered rooms' : 'Odd-numbered rooms'}
      className="grid grid-cols-2 gap-px bg-foreground/55 md:flex"
    >
      {sorted
        .filter((room) => roomNumber(room) % 2 === parity)
        .map((room) => (
          <li key={room.id} className="flex min-w-0 max-md:last:odd:col-span-2" style={{ flex: `${room.capacity + 2} 1 0` }}>
            <RoomCell room={room} dimmed={!matches(room)} door={door} onSelect={() => onSelectRoom(room)} />
          </li>
        ))}
    </ul>
  );

  return (
    <section aria-label={`Floor plan of ${blockName}, ${floorLabel}`}>
      <div className="mb-5 flex flex-wrap items-end gap-x-6 gap-y-4">
        <ChoiceGroup
          legend="Beds in the room"
          value={activeCapacity}
          onChange={setCapacity}
          options={[{ value: 0, label: 'Any' }, ...capacities.map((value) => ({ value, label: String(value) }))]}
        />
        <ChoiceGroup<Cooling>
          legend="Cooling"
          value={cooling}
          onChange={setCooling}
          options={[
            { value: 'ALL', label: 'Any' },
            { value: 'AC', label: 'AC' },
            { value: 'COOLER', label: 'Cooler' },
          ]}
        />
        <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium">
          <input type="checkbox" className="size-5" checked={onlyVacant} onChange={(e) => setOnlyVacant(e.target.checked)} />
          Vacant beds only
        </label>
      </div>

      {matchCount === 0 ? (
        <EmptyState
          title="No room on this floor matches"
          action={
            <Button variant="secondary" size="sm" onClick={reset}>
              Clear filters
            </Button>
          }
        >
          Try another floor, or clear the filters.
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-lg border-2 border-foreground/70 bg-background">
          {renderWing(0, 'bottom')}
          <div className="flex min-h-12 items-center justify-center gap-4 border-y border-foreground/55 bg-muted px-4 text-sm text-muted-foreground">
            Corridor
          </div>
          {renderWing(1, 'top')}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <BedGlyph status="VACANT" /> Vacant bed
        </span>
        <span className="inline-flex items-center gap-2">
          <BedGlyph status="OCCUPIED" /> Not available
        </span>
        <span>
          {matchCount === rooms.length
            ? `${plural(rooms.length, 'room')} on this floor.`
            : `${matchCount} of ${plural(rooms.length, 'room')} match.`}{' '}
          Select a room to see its beds and fee. The layout is a schematic, not to scale.
        </span>
      </div>
    </section>
  );
};

/** A bed seen from above. Beds that are not vacant are also crossed out. */
const BedGlyph: React.FC<{ status: BedDetail['status'] }> = ({ status }) => {
  const isVacant = status === 'VACANT';
  return (
    <svg viewBox="0 0 16 24" className="h-6 w-4 shrink-0" aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="14"
        height="22"
        rx="2"
        strokeWidth="1.5"
        className={isVacant ? 'fill-accent-soft stroke-accent-text' : 'fill-muted stroke-control'}
      />
      {isVacant ? (
        <rect x="4" y="3.500" width="8" height="5" rx="1.500" className="fill-accent-text" />
      ) : (
        <path d="M4 7l8 10M12 7L4 17" strokeWidth="1.500" className="stroke-control" />
      )}
    </svg>
  );
};

interface RoomCellProps {
  room: FloorRoomDetail;
  dimmed: boolean;
  door: 'top' | 'bottom';
  onSelect: () => void;
}

const RoomCell: React.FC<RoomCellProps> = ({ room, dimmed, door, onSelect }) => (
  <button
    type="button"
    disabled={dimmed}
    onClick={onSelect}
    aria-haspopup="dialog"
    aria-label={`Room ${room.room_number}: ${plural(room.capacity, 'bed')}, ${room.vacant_beds_count} vacant, ${
      room.is_air_conditioned ? 'air conditioned' : 'air cooled'
    }`}
    className={cn(
      'relative flex min-h-40 w-full flex-col gap-3 bg-background px-3 text-left transition-colors focus-visible:z-10 focus-visible:-outline-offset-2',
      door === 'bottom' ? 'pt-3 pb-5' : 'pt-5 pb-3',
      dimmed ? 'opacity-45' : 'hover:bg-accent-soft',
    )}
  >
    {/* Gap in the corridor wall where the door is */}
    <span
      aria-hidden="true"
      className={cn('absolute left-4 h-1.5 w-7 bg-accent-brand', door === 'bottom' ? 'bottom-0' : 'top-0')}
    />
    <span className="flex items-baseline justify-between gap-2">
      <span className="font-mono text-lg font-semibold">{room.room_number}</span>
      <span className="text-[0.8125rem] text-muted-foreground">{room.is_air_conditioned ? 'AC' : 'Cooler'}</span>
    </span>
    <span className="flex flex-wrap gap-1.5">
      {room.beds.map((bed) => (
        <BedGlyph key={bed.id} status={bed.status} />
      ))}
    </span>
    <span className="mt-auto text-[0.8125rem] font-medium">
      {room.vacant_beds_count > 0 ? `${room.vacant_beds_count} of ${room.capacity} vacant` : 'Full'}
    </span>
  </button>
);
