import React from 'react';
import type { CandidateMatch } from '../../types/roommate';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';

interface CandidateCardProps {
  candidate: CandidateMatch;
  onSendRequest: (studentId: string) => void;
  isSending: boolean;
  disabled: boolean;
}

export const CandidateCard: React.FC<CandidateCardProps> = ({ candidate, onSendRequest, isSending, disabled }) => {
  const score = candidate.score != null ? Math.round(candidate.score) : null;

  return (
    <article className="panel flex h-full flex-col p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">{candidate.full_name}</h3>
          <p className="text-sm text-muted-foreground">{candidate.student_id}</p>
        </div>
        {score !== null && (
          <p className="shrink-0 text-right leading-tight">
            <span className="block text-xl font-bold text-accent-text">{score}%</span>
            <span className="text-[0.8125rem] text-muted-foreground">match</span>
          </p>
        )}
      </div>
      {score !== null && (
        <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-border-strong">
          <div className="h-full rounded-full bg-accent-brand" style={{ width: `${score}%` }} />
        </div>
      )}

      <p className="mt-3 text-sm">
        {candidate.branch || 'Branch not recorded'}
        {candidate.cgpa != null && <span className="text-muted-foreground">, CGPA {candidate.cgpa.toFixed(2)}</span>}
      </p>
      {candidate.target_room && <p className="text-sm text-muted-foreground">Chose {candidate.target_room}</p>}
      {candidate.is_room_aligned && (
        <div className="mt-2">
          <Badge tone="success">Same room choice as you</Badge>
        </div>
      )}

      <div className="mt-auto pt-4">
        <Button
          variant="secondary"
          size="sm"
          className="w-full"
          disabled={disabled || candidate.has_pending_request}
          isLoading={isSending}
          aria-label={candidate.has_pending_request ? undefined : `Send a request to ${candidate.full_name}`}
          onClick={() => onSendRequest(candidate.student_id)}
        >
          {candidate.has_pending_request ? 'Request sent' : 'Send request'}
        </Button>
      </div>
    </article>
  );
};
