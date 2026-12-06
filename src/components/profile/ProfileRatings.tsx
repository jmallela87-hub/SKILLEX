import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, Star } from 'lucide-react';
import { Avatar, Card } from '@/components/ui/Misc';
import { Button } from '@/components/ui/Button';
import { getProfileRatingContext, getProfileSkillRatings, submitProfileRating, type ProfileSkillRatings, type RateableCollaboration } from '@/services/exchanges';
import { longDate } from '@/lib/format';
import { useToast } from '@/components/ui/Toast';
import { toMessage } from '@/lib/errors';

export function ProfileRatings({ profileId, allowRate = false }: { profileId: string; allowRate?: boolean }) {
  const toast = useToast();
  const [data, setData] = useState<ProfileSkillRatings | null>(null);
  const [eligible, setEligible] = useState<RateableCollaboration[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [ratings, contexts] = await Promise.all([
        getProfileSkillRatings(profileId),
        allowRate ? getProfileRatingContext(profileId) : Promise.resolve([]),
      ]);
      setData(ratings);
      setEligible(contexts);
      setSelectedId((current) => contexts.some((item) => item.source_id === current)
        ? current
        : contexts.find((item) => !item.already_rated)?.source_id ?? contexts[0]?.source_id ?? '');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Ratings could not be loaded.');
    }
  }, [allowRate, profileId]);

  useEffect(() => { void load(); }, [load]);

  const selected = eligible.find((item) => item.source_id === selectedId);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      await submitProfileRating({
        sourceType: selected.source_type,
        sourceId: selected.source_id,
        revieweeId: profileId,
        rating,
        review,
      });
      setReview('');
      toast('Your rating was saved.');
      await load();
    } catch (reason) { toast(toMessage(reason), 'error'); }
    finally { setSaving(false); }
  };

  const reviews = data?.reviews ?? [];
  const visibleReviews = showAll ? reviews : reviews.slice(0, 3);

  return (
    <Card className="p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-mute">Community feedback</p>
          <h2 className="mt-0.5 text-lg font-extrabold tracking-tight">Ratings</h2>
        </div>
        {data && data.count > 0
          ? <div className="flex items-center gap-1.5" aria-label={`${data.average} out of 5 stars, ${data.count} ratings`}>
            <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
            <strong>{data.average.toFixed(1)}</strong><span className="text-xs text-mute">({data.count})</span>
          </div>
          : data && <span className="text-xs text-mute">No ratings yet</span>}
      </div>

      {allowRate && eligible.length > 0 && <form onSubmit={(event) => void submit(event)} className="my-3 rounded-xl bg-soft p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold">Rate your collaboration</p>
          {eligible.length > 1
            ? <label className="sr-only" htmlFor="rating-collaboration">Choose an exchange or completed project</label>
            : <span className="max-w-full truncate text-xs text-mute">{selected?.source_title}</span>}
          {eligible.length > 1 && <select id="rating-collaboration" value={selectedId} onChange={(event) => setSelectedId(event.target.value)} className="h-9 max-w-full rounded-lg border border-neutral-300 bg-white px-2 text-xs">
            {eligible.map((item) => <option key={`${item.source_type}:${item.source_id}`} value={item.source_id}>{item.source_title}{item.already_rated ? ' · update rating' : ''}</option>)}
          </select>}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <div className="flex gap-0.5" role="radiogroup" aria-label="Choose a 1 to 5 star rating">
            {Array.from({ length: 5 }, (_, index) => {
              const value = index + 1;
              return <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} star${value === 1 ? '' : 's'}`}
                onClick={() => setRating(value)} className="rounded p-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                <Star className={`h-5 w-5 ${value <= rating ? 'fill-amber-400 text-amber-500' : 'text-neutral-400'}`} />
              </button>;
            })}
          </div>
          <span className="text-xs text-mute">{selected?.already_rated ? 'You can update your rating.' : 'Only confirmed collaborations qualify.'}</span>
        </div>
        <label className="sr-only" htmlFor="profile-rating-review">Optional review</label>
        <textarea id="profile-rating-review" maxLength={1000} rows={2} value={review} onChange={(event) => setReview(event.target.value)}
          placeholder="Write an optional review" className="mt-2 w-full resize-y rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-200" />
        <div className="mt-2 flex justify-end"><Button type="submit" size="sm" loading={saving}>{selected?.already_rated ? 'Update rating' : 'Save rating'}</Button></div>
      </form>}

      {allowRate && eligible.length === 0 && !error && <p className="py-2 text-xs text-mute">Rate after you complete a verified skill exchange or shared project with this person.</p>}
      {error ? <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <p role="alert" className="text-sm text-red-700">Couldn’t load ratings: {error}</p>
          <Button size="sm" variant="secondary" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void load()}>Retry</Button>
        </div>
        : !data ? <p className="py-3 text-sm text-mute">Loading ratings…</p>
          : reviews.length === 0 ? !allowRate && <p className="py-3 text-sm text-mute">Reviews from completed collaborations appear here.</p>
            : <div className="divide-y divide-line">
              {visibleReviews.map((item) => (
                <article key={item.id} className="flex gap-3 py-3 last:pb-0">
                  <Avatar name={item.reviewer_name} path={item.reviewer_avatar} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <p className="truncate text-sm font-bold">{item.reviewer_name} <span className="font-normal text-mute">@{item.reviewer_username}</span></p>
                      <time className="text-xs text-mute" dateTime={item.created_at}>{longDate(item.created_at)}</time>
                    </div>
                    <div className="mt-1 flex gap-0.5" aria-label={`${item.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }, (_, i) => <Star key={i} className={`h-3.5 w-3.5 ${i < item.rating ? 'fill-amber-400 text-amber-500' : 'text-neutral-300'}`} />)}
                    </div>
                    {item.review && <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-neutral-700">{item.review}</p>}
                  </div>
                </article>
              ))}
              {reviews.length > 3 && <button type="button" onClick={() => setShowAll((value) => !value)} className="mt-2 text-sm font-semibold underline underline-offset-2">{showAll ? 'Show fewer' : `Show all ${reviews.length} reviews`}</button>}
            </div>}
    </Card>
  );
}
