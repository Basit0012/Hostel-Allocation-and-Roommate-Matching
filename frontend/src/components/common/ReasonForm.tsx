import React, { useState } from 'react';
import { Button } from './Button';
import { Field } from './Field';

/** Asks staff for the reason of a refusal, which the student can read. */
export const ReasonForm: React.FC<{ submitLabel: string; onSubmit: (reason: string) => void }> = ({
  submitLabel,
  onSubmit,
}) => {
  const [reason, setReason] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (reason.trim()) onSubmit(reason.trim());
      }}
    >
      <Field label="Reason" hint="The student will see this.">
        {(control) => (
          <textarea
            {...control}
            data-autofocus
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        )}
      </Field>
      <Button type="submit" variant="danger" className="mt-4 w-full">
        {submitLabel}
      </Button>
    </form>
  );
};
