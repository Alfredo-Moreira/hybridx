import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ageOn } from '@hybridx/domain';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { PhotoThumb } from '../components/photos.tsx';
import { WeighInCard } from '../components/WeighIn.tsx';
import {
  Button,
  Card,
  ErrorNote,
  Field,
  PageTitle,
  Segmented,
  inputClass,
} from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import {
  fmtDay,
  fmtHeight,
  fmtWeight,
  fmtWeightChange,
  todayLocal,
  weightUnit,
} from '../lib/format.ts';
import type { PhotoPlan, Profile as ProfileT, ProfileSummary, UserSettings } from '../lib/types.ts';

const POSES = ['front', 'side', 'back'] as const;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-card bg-surface p-4">
      <p className="text-sm text-ink-2">{label}</p>
      <p className="num mt-1 font-display text-3xl font-bold">{value}</p>
    </div>
  );
}

export function Profile() {
  const summary = useQuery({
    queryKey: ['profile'],
    queryFn: () => api<ProfileSummary>('/api/profile'),
  });
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<UserSettings>('/api/settings'),
  });
  const gallery = useQuery({
    queryKey: ['photo-plans'],
    queryFn: () => api<PhotoPlan[]>('/api/photos/plans'),
  });
  const units = settings.data?.unitSystem ?? 'metric';
  const s = summary.data;
  if (summary.isPending) return <p className="p-4 text-ink-2">Loading…</p>;
  const p = s?.profile;
  const today = todayLocal();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pt-2">
        <Link to="/" className="inline-flex min-h-12 items-center text-ink-2">
          ‹ Today
        </Link>
        <Link
          to="/settings"
          className="inline-flex min-h-12 items-center px-2 font-semibold text-ink-2"
        >
          Settings
        </Link>
      </div>
      <ErrorNote error={summary.error} />

      {!p ? (
        <Card className="space-y-3">
          <h1 className="font-display text-4xl font-bold">Create your profile</h1>
          <p className="text-ink-2">Your name, height and goal. It takes a minute.</p>
          <Link
            to="/profile/edit?setup=1"
            className="flex min-h-12 items-center justify-center rounded-full bg-yellow font-semibold text-bg"
          >
            Create profile
          </Link>
        </Card>
      ) : (
        <>
          <header>
            <h1 className="font-display text-5xl leading-none font-bold tracking-tight">
              {p.displayName}
            </h1>
            <p className="mt-2 text-ink-2">
              {[
                p.birthDate ? `${ageOn(p.birthDate, today)} years` : null,
                p.heightM ? fmtHeight(p.heightM, units) : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'Add your age and height in Edit profile.'}
            </p>
            {p.goal && (
              <p className="mt-3 rounded-card border-l-4 border-yellow bg-surface p-4">
                <span className="block text-sm text-ink-2">Goal</span>
                {p.goal}
              </p>
            )}
          </header>

          <div className="grid grid-cols-2 gap-2">
            <Stat
              label="Bodyweight"
              value={
                s.bodyweight.latest
                  ? `${fmtWeight(s.bodyweight.latest.weightKg, units)} ${weightUnit(units)}`
                  : '–'
              }
            />
            <Stat
              label="30-day change"
              value={
                s.bodyweight.change30Kg == null
                  ? '–'
                  : fmtWeightChange(s.bodyweight.change30Kg, units)
              }
            />
            <Stat label="Workouts" value={String(s.totals.workouts)} />
            <Stat label="Records" value={String(s.totals.prs)} />
          </div>
          {s.totals.since && (
            <p className="text-sm text-ink-2">
              Training with hybridx since {fmtDay(s.totals.since.slice(0, 10))},{' '}
              {s.totals.weeksTrained} {s.totals.weeksTrained === 1 ? 'week' : 'weeks'} with a
              workout.
            </p>
          )}

          <Link
            to="/profile/edit"
            className="flex min-h-12 items-center justify-center rounded-full bg-surface-2 font-semibold"
          >
            Edit profile
          </Link>
        </>
      )}

      <section aria-labelledby="photos-h" className="space-y-2">
        <h2 id="photos-h" className="pt-2 font-semibold">
          Progress photos
        </h2>
        {!gallery.data?.length ? (
          <p className="text-sm text-ink-2">
            None yet. Take before photos for your block on the{' '}
            <Link to="/plan" className="font-semibold text-blue">
              Plan
            </Link>{' '}
            tab.
          </p>
        ) : (
          gallery.data.map((plan) => (
            <Card key={plan.id}>
              <p className="font-semibold">
                Block from {fmtDay(plan.startDate)}
                {plan.status === 'active' && (
                  <span className="ml-2 text-sm text-ink-2">current</span>
                )}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {POSES.flatMap((pose) =>
                  (['before', 'after'] as const).map((phase) => {
                    const ph = plan.photos.find((x) => x.pose === pose && x.phase === phase);
                    return ph ? <PhotoThumb key={ph.id} photo={ph} /> : null;
                  }),
                )}
              </div>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}

/** Create or edit the profile. With `?setup=1` it is the first-run flow (units and a weigh-in too). */
export function ProfileEdit() {
  const summary = useQuery({
    queryKey: ['profile'],
    queryFn: () => api<ProfileSummary>('/api/profile'),
  });
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => api<UserSettings>('/api/settings'),
  });
  if (summary.isPending || settings.isPending) return <p className="p-4 text-ink-2">Loading…</p>;
  return (
    <ProfileForm
      initial={summary.data?.profile ?? null}
      units={settings.data?.unitSystem ?? 'metric'}
    />
  );
}

function ProfileForm({
  initial,
  units: initialUnits,
}: {
  initial: ProfileT | null;
  units: UserSettings['unitSystem'];
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const setup = params.has('setup') || !initial;
  const [units, setUnits] = useState(initialUnits);
  const [f, setF] = useState({
    displayName: initial?.displayName ?? '',
    birthDate: initial?.birthDate ?? '',
    height: initial?.heightM
      ? units === 'metric'
        ? String(Math.round(initial.heightM * 100))
        : String(Math.round(initial.heightM / 0.0254))
      : '',
    goal: initial?.goal ?? '',
    sexForNorms: initial?.sexForNorms ?? null,
  });
  const heightM = f.height
    ? units === 'metric'
      ? Number(f.height) / 100
      : Number(f.height) * 0.0254
    : null;
  const save = useMutation({
    mutationFn: async () => {
      if (units !== initialUnits)
        await api('/api/settings', { method: 'PUT', body: { unitSystem: units } });
      return api('/api/profile', {
        method: 'PUT',
        body: {
          displayName: f.displayName,
          birthDate: f.birthDate || null,
          heightM: heightM && Number.isFinite(heightM) ? Math.round(heightM * 1000) / 1000 : null,
          goal: f.goal.trim() || null,
          sexForNorms: f.sexForNorms,
        },
      });
    },
    onSuccess: async () => {
      await qc.invalidateQueries();
      navigate(setup ? '/' : '/profile');
    },
  });

  return (
    <div className="space-y-4">
      {!setup && (
        <Link to="/profile" className="inline-flex min-h-12 items-center pt-2 text-ink-2">
          ‹ Profile
        </Link>
      )}
      <PageTitle
        sub={setup ? 'Only your name is required. You can change all of it later.' : undefined}
      >
        {setup ? 'Create your profile' : 'Edit profile'}
      </PageTitle>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <Card className="space-y-4">
          <Field label="Name">
            <input
              className={inputClass}
              autoComplete="nickname"
              required
              maxLength={60}
              value={f.displayName}
              onChange={(e) => setF({ ...f, displayName: e.target.value })}
            />
          </Field>
          {setup && (
            <Segmented
              label="Units"
              value={units}
              options={[
                { value: 'metric', label: 'kg, cm, km' },
                { value: 'imperial', label: 'lb, in, mi' },
              ]}
              onChange={setUnits}
            />
          )}
          <Field label="Birth date" hint="Shows your age. Optional.">
            <input
              className={inputClass}
              type="date"
              max={todayLocal()}
              value={f.birthDate}
              onChange={(e) => setF({ ...f, birthDate: e.target.value })}
            />
          </Field>
          <Field label={units === 'metric' ? 'Height (cm)' : 'Height (inches)'}>
            <input
              className={inputClass}
              inputMode="decimal"
              value={f.height}
              onChange={(e) => setF({ ...f, height: e.target.value })}
            />
          </Field>
          <Segmented
            label="Sex (for comparing with people your age)"
            value={f.sexForNorms ?? 'unset'}
            options={[
              { value: 'female', label: 'Female' },
              { value: 'male', label: 'Male' },
              { value: 'unset', label: 'Not set' },
            ]}
            onChange={(v) => setF({ ...f, sexForNorms: v === 'unset' ? null : v })}
          />
          <p className="-mt-2 text-xs text-ink-3">
            Optional. Fitness norms differ by sex; this is used only for that comparison.
          </p>
          <Field label="Goal" hint="One line, e.g. “Sub-90 HYROX Open by May”. Optional.">
            <input
              className={inputClass}
              maxLength={200}
              value={f.goal}
              onChange={(e) => setF({ ...f, goal: e.target.value })}
            />
          </Field>
        </Card>
        <ErrorNote error={save.error} />
        <Button type="submit" className="w-full" disabled={!f.displayName.trim() || save.isPending}>
          {setup ? 'Create profile' : 'Save profile'}
        </Button>
      </form>
      {setup && (
        <>
          <WeighInCard />
          <Button variant="ghost" className="w-full" onClick={() => navigate('/')}>
            Skip for now
          </Button>
        </>
      )}
    </div>
  );
}
