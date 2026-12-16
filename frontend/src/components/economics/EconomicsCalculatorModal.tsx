import React, { useEffect, useState } from 'react';
import { livingApi } from '../../api/livingApi';
import type { EconomicsCalculationResult } from '../../types/living';
import { errorMessage, formatNumber, formatRupees, plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ButtonLink } from '../common/Button';
import { Modal } from '../common/Dialog';
import { ErrorState, Skeleton } from '../common/Feedback';
import { ChoiceGroup, Field } from '../common/Field';

type Cooling = 'AIR_CONDITIONED' | 'AIR_COOLED';
type MealPlan = 'FOUR_MEAL' | 'THREE_MEAL' | 'TWO_MEAL';

interface EconomicsCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SEATERS = [1, 2, 3, 4, 5, 6].map((value) => ({ value, label: String(value) }));

export const EconomicsCalculatorModal: React.FC<EconomicsCalculatorModalProps> = ({ isOpen, onClose }) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title="Fee estimator"
    description="What one standard room costs you over a ten-month session."
    maxWidth="860px"
  >
    <Estimator onClose={onClose} />
  </Modal>
);

const Estimator: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [seater, setSeater] = useState(2);
  const [cooling, setCooling] = useState<Cooling>('AIR_CONDITIONED');
  const [isEarly, setIsEarly] = useState(true);
  const [cuisineId, setCuisineId] = useState('NORTH_INDIAN');
  const [mealPlan, setMealPlan] = useState<MealPlan>('FOUR_MEAL');
  const [units, setUnits] = useState(750);
  const [result, setResult] = useState<EconomicsCalculationResult | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    // Short pause so dragging the units slider sends one request, not dozens.
    const timer = window.setTimeout(() => {
      livingApi
        .calculateEconomics({
          category: 'STANDARD',
          seater_count: seater,
          cooling_type: cooling,
          is_edb_eligible: isEarly,
          mess_cuisine: cuisineId,
          meal_plan: mealPlan,
          estimated_kwh: units,
        })
        .then((data) => {
          if (!active) return;
          setResult(data);
          setError('');
        })
        .catch((err) => active && setError(errorMessage(err, 'The estimate could not be calculated.')));
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [seater, cooling, isEarly, cuisineId, mealPlan, units, attempt]);

  const pickSeater = (value: number) => {
    setSeater(value);
    // The fee table lists no air-cooled single room.
    if (value === 1) setCooling('AIR_CONDITIONED');
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1.15fr_1fr]">
      <div className="grid content-start gap-5">
        <ChoiceGroup legend="Beds in the room" options={SEATERS} value={seater} onChange={pickSeater} />
        <ChoiceGroup<Cooling>
          legend="Cooling"
          options={[
            { value: 'AIR_CONDITIONED', label: 'Air conditioned' },
            { value: 'AIR_COOLED', label: seater === 1 ? 'Air cooled (no single rooms)' : 'Air cooled', disabled: seater === 1 },
          ]}
          value={cooling}
          onChange={setCooling}
        />
        <Field label="Mess cuisine">
          {(control) => (
            <select {...control} value={cuisineId} onChange={(e) => setCuisineId(e.target.value)}>
              {(result?.mess.available_cuisines ?? [{ id: 'NORTH_INDIAN', name: 'North Indian Royal Feast', monthly_fee: 4500 }]).map(
                (cuisine) => (
                  <option key={cuisine.id} value={cuisine.id}>
                    {cuisine.name}, {formatRupees(cuisine.monthly_fee)} a month
                  </option>
                ),
              )}
            </select>
          )}
        </Field>
        <ChoiceGroup<MealPlan>
          legend="Meals a day"
          options={[
            { value: 'FOUR_MEAL', label: '4 meals' },
            { value: 'THREE_MEAL', label: '3 meals' },
            { value: 'TWO_MEAL', label: '2 meals' },
          ]}
          value={mealPlan}
          onChange={setMealPlan}
        />
        <Field
          label={`Electricity used by the room: ${formatNumber(units)} units`}
          hint={
            result
              ? `${formatNumber(result.electricity.quota_kwh)} units are included. Beyond that, roommates share ₹${result.electricity.rate_per_unit.toFixed(2)} a unit.`
              : 'Units used over the whole session.'
          }
        >
          {(control) => (
            <input
              {...control}
              className="h-11 w-full"
              type="range"
              min={200}
              max={1500}
              step={25}
              value={units}
              aria-valuetext={`${units} units`}
              onChange={(e) => setUnits(Number(e.target.value))}
            />
          )}
        </Field>
        <label className="flex min-h-11 items-center gap-3 rounded-md border border-border-strong px-3.5 py-2.5 text-sm">
          <input type="checkbox" className="size-5 shrink-0" checked={isEarly} onChange={(e) => setIsEarly(e.target.checked)} />
          <span>
            <span className="block font-medium">Include the Early Decision Benefit (EDB)</span>
            <span className="block text-muted-foreground">{result ? formatRupees(result.pricing.edb_savings) : '₹10,000'} off for committing early to the session.</span>
          </span>
        </label>
      </div>

      <div className="panel h-fit p-5" aria-live="polite">
        {error ? (
          <ErrorState title="No estimate for this room" message={error} onRetry={() => setAttempt((n) => n + 1)} />
        ) : !result ? (
          <Skeleton label="Calculating the estimate" rows={4} rowClassName="h-10" />
        ) : (
          <>
            <h3 className="font-semibold">Estimate for one resident</h3>
            <dl className="mt-3 text-sm">
              <Line label="Room fee" note={`${plural(result.specification.seater_count, 'bed')}, ${result.specification.cooling_type === 'AIR_CONDITIONED' ? 'air conditioned' : 'air cooled'}`} value={formatRupees(result.pricing.standard_fee)} />
              {result.specification.is_edb_eligible && (
                <Line label="Early Decision Benefit" value={`−${formatRupees(result.pricing.edb_savings)}`} tone="ok" />
              )}
              <Line label="Mess, ten months" note={result.mess.cuisine_name} value={formatRupees(result.mess.session_10_month_fee)} />
              <Line
                label="Extra electricity"
                note={
                  result.electricity.overage_kwh > 0
                    ? `${formatNumber(result.electricity.overage_kwh)} units over, shared by ${result.specification.seater_count}`
                    : 'Within the included units'
                }
                value={formatRupees(result.electricity.per_resident_share)}
              />
            </dl>
            <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-border-strong pt-4">
              <span className="font-semibold">Estimated total</span>
              <span className="text-2xl font-bold tracking-[-0.02em]">
                {formatRupees(result.summary.total_annual_cost)}
              </span>
            </div>
            <p className="mt-2 text-[0.8125rem] text-muted-foreground">
              An estimate from the portal's fee table, not a bill. Confirm the final amount with the hostel office.
            </p>
            <ButtonLink
              to={`/rooms?seater=${seater}&cooling=${cooling === 'AIR_CONDITIONED' ? 'AC' : 'COOLER'}&category=STANDARD`}
              onClick={onClose}
              className="mt-4 w-full"
            >
              See rooms like this
            </ButtonLink>
          </>
        )}
      </div>
    </div>
  );
};

const Line: React.FC<{ label: string; note?: string; value: string; tone?: 'ok' }> = ({ label, note, value, tone }) => (
  <div className="flex items-baseline justify-between gap-4 border-b border-border py-2.5 last:border-0">
    <dt>
      {label}
      {note && <span className="block text-[0.8125rem] text-muted-foreground">{note}</span>}
    </dt>
    <dd className={cn('shrink-0 font-semibold', tone === 'ok' && 'text-ok')}>{value}</dd>
  </div>
);
