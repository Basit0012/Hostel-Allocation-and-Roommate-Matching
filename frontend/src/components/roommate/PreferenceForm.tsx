import React, { useId, useState } from 'react';
import type { FoodPreference, RoommatePreferences } from '../../types/roommate';
import { errorMessage } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '../common/Button';
import { Notice } from '../common/Feedback';
import { ChoiceGroup } from '../common/Field';

type ScaleName = Exclude<keyof RoommatePreferences, 'food_preference'>;

const SCALES: ReadonlyArray<{ name: ScaleName; label: string; weight: number; low: string; high: string }> = [
  { name: 'sleeping_schedule', label: 'When do you sleep?', weight: 22, low: 'Before 10 PM', high: 'After 1 AM' },
  { name: 'cleanliness', label: 'How tidy do you keep a room?', weight: 17, low: 'Relaxed', high: 'Very tidy' },
  { name: 'study_habits', label: 'How do you study in the room?', weight: 17, low: 'In silence', high: 'With others' },
  { name: 'noise_tolerance', label: 'How much noise is fine?', weight: 11, low: 'Very little', high: 'A lot' },
  { name: 'social_preference', label: 'Do you like having guests?', weight: 11, low: 'Keep it quiet', high: 'Often' },
  { name: 'temperature_pref', label: 'How cool do you like the room?', weight: 11, low: 'Warm', high: 'Very cold' },
];

const NEUTRAL: RoommatePreferences = {
  sleeping_schedule: 3,
  cleanliness: 3,
  study_habits: 3,
  noise_tolerance: 3,
  food_preference: 'FLEXIBLE',
  social_preference: 3,
  temperature_pref: 3,
};

interface PreferenceFormProps {
  initialValues: RoommatePreferences | null;
  onSave: (values: RoommatePreferences) => Promise<void>;
}

export const PreferenceForm: React.FC<PreferenceFormProps> = ({ initialValues, onSave }) => {
  const [values, setValues] = useState(initialValues ?? NEUTRAL);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSaving(true);
    try {
      await onSave(values);
    } catch (err) {
      setError(errorMessage(err, 'Your preferences could not be saved. Try again.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="divide-y divide-border">
        {SCALES.map(({ name, ...scale }) => (
          <ScaleQuestion
            key={name}
            {...scale}
            value={values[name]}
            onChange={(value) => setValues((current) => ({ ...current, [name]: value }))}
          />
        ))}
        <div className="py-5">
          <ChoiceGroup<FoodPreference>
            legend="What do you eat? (11% of the match)"
            value={values.food_preference}
            onChange={(food_preference) => setValues((current) => ({ ...current, food_preference }))}
            options={[
              { value: 'VEGETARIAN', label: 'Vegetarian' },
              { value: 'NON_VEGETARIAN', label: 'Non-vegetarian' },
              { value: 'FLEXIBLE', label: 'Either is fine' },
            ]}
          />
        </div>
      </div>
      {error && (
        <Notice tone="error" className="mb-4">
          {error}
        </Notice>
      )}
      <Button type="submit" isLoading={isSaving} className="w-full sm:w-auto">
        Save preferences
      </Button>
    </form>
  );
};

interface ScaleQuestionProps {
  label: string;
  weight: number;
  low: string;
  high: string;
  value: number;
  onChange: (value: number) => void;
}

/** Five steps between two described ends, as radio buttons. */
const ScaleQuestion: React.FC<ScaleQuestionProps> = ({ label, weight, low, high, value, onChange }) => {
  const name = useId();
  return (
    <fieldset className="py-5 first:pt-0">
      <legend className="float-left mb-3 w-full text-sm font-medium">
        {label} <span className="font-normal text-muted-foreground">({weight}% of the match)</span>
      </legend>
      <div className="clear-both grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5].map((step) => (
          <label
            key={step}
            className={cn(
              'relative inline-flex min-h-11 items-center justify-center rounded-md border text-sm font-semibold transition-colors',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
              step === value
                ? 'border-accent-text bg-accent-soft text-accent-text'
                : 'border-border-strong bg-background hover:border-control',
            )}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={step === value}
              onChange={() => onChange(step)}
              aria-label={step === 1 ? `1, ${low}` : step === 5 ? `5, ${high}` : String(step)}
            />
            {step}
          </label>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex justify-between text-[0.8125rem] text-muted-foreground">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </fieldset>
  );
};
