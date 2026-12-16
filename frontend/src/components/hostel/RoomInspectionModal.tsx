import React from 'react';
import type { FloorRoomDetail, HostelDetail } from '../../types/hostel';
import { useAuth } from '../../context/AuthContext';
import { formatNumber, formatRupees, plural } from '@/lib/format';
import { ButtonLink } from '../common/Button';
import { Modal } from '../common/Dialog';
import { RoomPlan } from './RoomPlan';

interface RoomInspectionModalProps {
  room: FloorRoomDetail | null;
  hostel: HostelDetail;
  blockName: string;
  floorLabel: string;
  onClose: () => void;
}

/** Why this account cannot pick a room in a hostel, or null when it can. */
export function useRoomRestriction() {
  const { user, isAuthenticated, isStudent } = useAuth();
  return (genderPolicy: string): string | null => {
    if (!isAuthenticated) return null;
    if (!isStudent) return 'Only students can apply for rooms.';
    if (user?.student?.active_allocation) return 'You already have a bed for this session.';
    const gender = user?.student?.gender;
    if (genderPolicy !== 'CO_ED' && gender && genderPolicy !== gender) {
      return `This hostel is for ${genderPolicy === 'FEMALE' ? 'girls' : 'boys'} only.`;
    }
    return null;
  };
}

export const RoomInspectionModal: React.FC<RoomInspectionModalProps> = ({
  room,
  hostel,
  blockName,
  floorLabel,
  onClose,
}) => {
  const restrictionFor = useRoomRestriction();
  if (!room) return null;

  const restriction =
    room.vacant_beds_count === 0 ? 'Every bed in this room is taken.' : restrictionFor(hostel.gender_policy);

  const facts: Array<[string, React.ReactNode]> = [
    ['Room type', `${room.category_display}, ${plural(room.capacity, 'bed')}`],
    ['Cooling', room.is_air_conditioned ? 'Air conditioned' : 'Air cooled'],
    ['Washroom', room.washroom_type === 'ATTACHED' ? 'Attached' : 'Shared'],
    ['Electricity included', room.quota_kwh != null ? `${formatNumber(room.quota_kwh)} units a session` : 'Not published'],
    ['Fee for ten months', formatRupees(room.standard_fee)],
    ['With Early Decision Benefit', formatRupees(room.edb_fee)],
  ];

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Room ${room.room_number}`}
      description={`${hostel.name}, ${blockName}, ${floorLabel}`}
      footer={
        restriction ? (
          <p className="text-sm text-muted-foreground">{restriction}</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-[34ch] flex-1 basis-48 text-sm text-muted-foreground">
              Choosing a room adds it to your application. It does not hold a bed.
            </p>
            <ButtonLink to={`/apply?hostel=${hostel.id}&room=${room.id}`}>Use as first choice</ButtonLink>
          </div>
        )
      }
    >
      <h3 className="mb-3 text-lg">
        {room.vacant_beds_count > 0
          ? `${room.vacant_beds_count} of ${plural(room.capacity, 'bed')} vacant`
          : 'No vacant beds'}
      </h3>
      <RoomPlan beds={room.beds} attachedWashroom={room.washroom_type === 'ATTACHED'} />
      <dl className="mt-5 divide-y divide-border border-t border-border">
        {facts.map(([term, value]) => (
          <div key={term} className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">{term}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
};
