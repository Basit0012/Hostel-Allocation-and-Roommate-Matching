import React from 'react';
import type { FloorRoomDetail } from '../../types/hostel';
import type { RoomSummary } from '../../types/room';
import { formatNumber, formatRupees, plural } from '@/lib/format';
import { Badge } from '../common/Badge';
import { RoomPlan } from './RoomPlan';

interface RoomCardProps {
  room: FloorRoomDetail | RoomSummary;
  /** Where the room is, when the page does not already say so. */
  location?: string;
  action?: React.ReactNode;
}

export const RoomCard: React.FC<RoomCardProps> = ({ room, location, action }) => (
  <article className="panel flex h-full flex-col p-5 transition-colors hover:border-foreground">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-2xl leading-none">Room {room.room_number}</h3>
        {location && <p className="mt-1.5 truncate text-muted-foreground">{location}</p>}
      </div>
      <Badge tone={room.vacant_beds_count > 0 ? 'success' : 'neutral'}>
        {room.vacant_beds_count > 0 ? `${room.vacant_beds_count} vacant` : 'Full'}
      </Badge>
    </div>

    <RoomPlan beds={room.beds} attachedWashroom={room.washroom_type === 'ATTACHED'} className="my-5" />

    <p className="font-semibold">
      {plural(room.capacity, 'bed')}, {room.is_air_conditioned ? 'air conditioned' : 'air cooled'},{' '}
      {room.washroom_type === 'ATTACHED' ? 'attached washroom' : 'shared washroom'}
    </p>
    <p className="text-sm text-muted-foreground">
      {room.category_display}
      {room.quota_kwh != null && `, ${formatNumber(room.quota_kwh)} units of electricity included`}
    </p>

    <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-5">
      <div>
        <p className="text-2xl leading-tight font-bold">{formatRupees(room.standard_fee)}</p>
        {room.edb_fee != null && (
          <p className="text-sm text-muted-foreground">{formatRupees(room.edb_fee)} early fee</p>
        )}
      </div>
      {action}
    </div>
  </article>
);
