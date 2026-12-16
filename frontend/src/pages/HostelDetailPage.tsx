import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calculator } from 'lucide-react';
import { hostelsApi } from '../api/hostelsApi';
import type { FloorRoomDetail, HostelDetail } from '../types/hostel';
import { Badge, StatusBadge } from '../components/common/Badge';
import { SignPlate } from '../components/common/SignPlate';
import { Button, ButtonLink } from '../components/common/Button';
import { EmptyState, ErrorState, Skeleton } from '../components/common/Feedback';
import { ChoiceGroup } from '../components/common/Field';
import { ArchitecturalFloorPlan } from '../components/hostel/ArchitecturalFloorPlan';
import { RoomCard } from '../components/hostel/RoomCard';
import { RoomInspectionModal } from '../components/hostel/RoomInspectionModal';
import { VacancyMeter } from '../components/hostel/VacancyMeter';
import { Page, PageHeader } from '../components/layout/Page';
import { ContinuousTabs } from '../components/watermelon/ContinuousTabs';
import { EconomicsCalculatorModal } from '../components/economics/EconomicsCalculatorModal';
import { errorMessage, shortHostelName } from '@/lib/format';

export const HostelDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [hostel, setHostel] = useState<HostelDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [blockId, setBlockId] = useState<number | null>(null);
  const [floorNumber, setFloorNumber] = useState<number | null>(null);
  const [view, setView] = useState('plan');
  const [inspectedRoom, setInspectedRoom] = useState<FloorRoomDetail | null>(null);
  const [isCalcOpen, setIsCalcOpen] = useState(false);

  const load = useCallback(() => {
    setIsLoading(true);
    setError('');
    hostelsApi
      .getHostelDetail(Number(id))
      .then((data) => setHostel(data.hostel))
      .catch((err) => {
        setHostel(null);
        setError(errorMessage(err, 'This hostel could not be loaded.'));
      })
      .finally(() => setIsLoading(false));
  }, [id]);

  useEffect(() => {
    setBlockId(null);
    setFloorNumber(null);
    load();
  }, [load]);

  const backLink = (
    <Link to="/hostels" className="-mt-3 mb-3 inline-flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline">
      <ArrowLeft size={16} aria-hidden="true" />
      All hostels
    </Link>
  );

  if (isLoading || !hostel) {
    return (
      <Page title="Hostel">
        <PageHeader title="Hostel" back={backLink} />
        {isLoading ? (
          <Skeleton label="Loading the hostel" rows={3} rowClassName="h-40" />
        ) : (
          <div className="grid gap-4">
            <ErrorState title="This hostel is not available" message={error} onRetry={load} />
            <ButtonLink to="/hostels" variant="secondary" className="justify-self-start">
              See all hostels
            </ButtonLink>
          </div>
        )}
      </Page>
    );
  }

  const block = hostel.blocks.find((b) => b.id === blockId) ?? hostel.blocks[0];
  // Moving between blocks keeps the floor when the other block has it too.
  const floor = block?.floors.find((f) => f.floor_number === floorNumber) ?? block?.floors[0];

  return (
    <Page title={hostel.name}>
      <PageHeader
        back={backLink}
        mark={<SignPlate code={hostel.code} className="max-sm:size-16 max-sm:[&>.sign-type]:text-4xl" />}
        title={shortHostelName(hostel.name)}
        description={hostel.description}
        actions={
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <VacancyMeter vacant={hostel.vacant_beds} total={hostel.total_beds} className="w-40" />
            <Button variant="secondary" onClick={() => setIsCalcOpen(true)}>
              <Calculator size={17} aria-hidden="true" />
              Estimate fees
            </Button>
          </div>
        }
      >
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone="info" icon={null}>
            {hostel.gender_policy_display}
          </Badge>
          <StatusBadge status={hostel.status} label={hostel.status_display} />
        </div>
      </PageHeader>

      {!block ? (
        <EmptyState title="No rooms listed yet">The hostel office has not added blocks to this hostel.</EmptyState>
      ) : (
        <div data-enter>
          <div className="mb-6 flex flex-wrap gap-x-8 gap-y-4 border-b border-border pb-6">
            <ChoiceGroup
              legend="Block"
              value={block.id}
              onChange={setBlockId}
              options={hostel.blocks.map((b) => ({ value: b.id, label: b.name }))}
            />
            {floor && (
              <ChoiceGroup
                legend="Floor"
                value={floor.floor_number}
                onChange={setFloorNumber}
                options={block.floors.map((f) => ({ value: f.floor_number, label: f.label }))}
              />
            )}
          </div>

          {!floor || floor.rooms.length === 0 ? (
            <EmptyState title="No rooms on this floor">Choose another floor or block.</EmptyState>
          ) : (
            <ContinuousTabs
              label="View"
              value={view}
              onChange={setView}
              tabs={[
                { id: 'plan', label: 'Floor plan' },
                { id: 'list', label: 'Room list' },
              ]}
              panelClassName="mt-5"
            >
              {view === 'plan' ? (
                <ArchitecturalFloorPlan
                  floorLabel={floor.label}
                  blockName={block.name}
                  rooms={floor.rooms}
                  onSelectRoom={setInspectedRoom}
                />
              ) : (
                <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {floor.rooms.map((room) => (
                    <li key={room.id}>
                      <RoomCard
                        room={room}
                        action={
                          <Button
                            variant="secondary"
                            size="sm"
                            aria-label={`Inspect room ${room.room_number}`}
                            aria-haspopup="dialog"
                            onClick={() => setInspectedRoom(room)}
                          >
                            Inspect
                          </Button>
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
            </ContinuousTabs>
          )}
        </div>
      )}

      <RoomInspectionModal
        room={inspectedRoom}
        hostel={hostel}
        blockName={block?.name ?? ''}
        floorLabel={floor?.label ?? ''}
        onClose={() => setInspectedRoom(null)}
      />
      <EconomicsCalculatorModal isOpen={isCalcOpen} onClose={() => setIsCalcOpen(false)} />
    </Page>
  );
};
