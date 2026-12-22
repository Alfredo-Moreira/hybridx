import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { api } from '../lib/api.ts';
import { fmtDay, todayLocal } from '../lib/format.ts';
import { shrinkToJpeg } from '../lib/photo.ts';
import type { PhotoPhase, PhotoPose, ProgressPhoto } from '../lib/types.ts';
import { Button, Card, ErrorNote, Segmented, Sheet } from './ui.tsx';

const POSES: PhotoPose[] = ['front', 'side', 'back'];
const LABEL: Record<PhotoPose | PhotoPhase, string> = {
  front: 'Front',
  side: 'Side',
  back: 'Back',
  before: 'Before',
  after: 'After',
};

/** A private photo; the browser sends the session cookie, the server never caches it. */
export function PhotoThumb({
  photo,
  className = '',
}: {
  photo: ProgressPhoto;
  className?: string;
}) {
  return (
    <img
      src={`/api/photos/${photo.id}`}
      alt={`${LABEL[photo.phase]}, ${LABEL[photo.pose].toLowerCase()}, ${fmtDay(photo.takenOn)}`}
      loading="lazy"
      className={`aspect-[3/4] w-full rounded-cell bg-surface-2 object-cover ${className}`}
    />
  );
}

/** Before/after slots for one plan, with capture, compare and delete (docs/product/features/profile-and-body.md). */
export function PlanPhotos({ planId, startDate }: { planId: string; startDate: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['photos', planId],
    queryFn: () => api<ProgressPhoto[]>(`/api/photos?planId=${planId}`),
  });
  const [phase, setPhase] = useState<PhotoPhase>(() =>
    todayLocal() > startDate ? 'after' : 'before',
  );
  const [open, setOpen] = useState<ProgressPhoto | null>(null);
  const [compare, setCompare] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef<PhotoPose>('front');

  const upload = useMutation({
    mutationFn: async ({ pose, file }: { pose: PhotoPose; file: File }) => {
      const jpeg = await shrinkToJpeg(file);
      const qs = new URLSearchParams({ planId, phase, pose, takenOn: todayLocal() });
      return api<ProgressPhoto>(`/api/photos?${qs}`, { method: 'POST', body: jpeg });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['photos'] });
      void qc.invalidateQueries({ queryKey: ['photo-plans'] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/photos/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setOpen(null);
      void qc.invalidateQueries({ queryKey: ['photos'] });
      void qc.invalidateQueries({ queryKey: ['photo-plans'] });
    },
  });

  const photos = q.data ?? [];
  const slot = (ph: PhotoPhase, pose: PhotoPose) =>
    photos.find((p) => p.phase === ph && p.pose === pose);
  const canCompare = POSES.some((pose) => slot('before', pose) && slot('after', pose));

  return (
    <Card className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Photos</h2>
        <p className="text-xs text-ink-2">Private. Location data removed.</p>
      </div>
      <Segmented
        label="Phase"
        value={phase}
        options={[
          { value: 'before', label: 'Before' },
          { value: 'after', label: 'After' },
        ]}
        onChange={setPhase}
      />
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) upload.mutate({ pose: pending.current, file });
        }}
      />
      <ul className="grid grid-cols-3 gap-2">
        {POSES.map((pose) => {
          const p = slot(phase, pose);
          const busy = upload.isPending && upload.variables?.pose === pose;
          return (
            <li key={pose}>
              {p ? (
                <button
                  type="button"
                  className="block w-full"
                  onClick={() => setOpen(p)}
                  aria-label={`${LABEL[phase]} ${pose} photo, open`}
                >
                  <PhotoThumb photo={p} />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={upload.isPending}
                  onClick={() => {
                    pending.current = pose;
                    input.current?.click();
                  }}
                  className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-1 rounded-cell border border-dashed border-line text-ink-2 disabled:opacity-50"
                  aria-label={`Take ${phase} ${pose} photo`}
                >
                  <span aria-hidden className="text-2xl leading-none">
                    ＋
                  </span>
                  <span className="text-sm">{busy ? 'Saving…' : LABEL[pose]}</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <ErrorNote error={upload.error ?? q.error} />
      {canCompare && (
        <Button variant="secondary" className="w-full" onClick={() => setCompare(true)}>
          Compare before and after
        </Button>
      )}

      <Sheet
        open={!!open}
        onClose={() => setOpen(null)}
        title={open ? `${LABEL[open.phase]} · ${LABEL[open.pose]}` : ''}
      >
        {open && (
          <div className="space-y-3">
            <PhotoThumb photo={open} className="aspect-auto max-h-[60dvh] object-contain" />
            <p className="text-sm text-ink-2">Taken {fmtDay(open.takenOn)}</p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  pending.current = open.pose;
                  setPhase(open.phase);
                  setOpen(null);
                  input.current?.click();
                }}
              >
                Retake
              </Button>
              <DeleteButton onConfirm={() => remove.mutate(open.id)} busy={remove.isPending} />
            </div>
            <ErrorNote error={remove.error} />
          </div>
        )}
      </Sheet>

      <Sheet open={compare} onClose={() => setCompare(false)} title="Before and after">
        <div className="space-y-4">
          {POSES.map((pose) => {
            const b = slot('before', pose);
            const a = slot('after', pose);
            if (!b || !a) return null;
            return (
              <figure key={pose}>
                <figcaption className="mb-1 font-semibold">{LABEL[pose]}</figcaption>
                <div className="grid grid-cols-2 gap-2">
                  {[b, a].map((p) => (
                    <div key={p.id}>
                      <PhotoThumb photo={p} />
                      <p className="mt-1 text-xs text-ink-2">
                        {LABEL[p.phase]} · {fmtDay(p.takenOn)}
                      </p>
                    </div>
                  ))}
                </div>
              </figure>
            );
          })}
        </div>
      </Sheet>
    </Card>
  );
}

/** Two-step delete: no browser confirm() dialogs. */
function DeleteButton({ onConfirm, busy }: { onConfirm: () => void; busy: boolean }) {
  const [armed, setArmed] = useState(false);
  return armed ? (
    <Button variant="danger" className="flex-1" disabled={busy} onClick={onConfirm}>
      Delete for good
    </Button>
  ) : (
    <Button variant="ghost" className="flex-1" onClick={() => setArmed(true)}>
      Delete
    </Button>
  );
}
