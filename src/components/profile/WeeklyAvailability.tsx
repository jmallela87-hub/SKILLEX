import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, Clock3 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Misc';
import { useToast } from '@/components/ui/Toast';
import { getMyAvailability, saveMyAvailability } from '@/services/availability';
import { toMessage } from '@/lib/errors';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
type Slot = { start_time: string; end_time: string };

export function WeeklyAvailability({ userId }: { userId: string }) {
  const toast = useToast();
  const timeZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', []);
  const [slots, setSlots] = useState<Record<number, Slot>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const rows = await getMyAvailability(userId);
      setSlots(Object.fromEntries(rows.map((row) => [row.weekday, { start_time: row.start_time.slice(0, 5), end_time: row.end_time.slice(0, 5) }])));
    } catch (error) { toast(toMessage(error), 'error'); }
    finally { setLoading(false); }
  }, [userId, toast]);

  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (Object.values(slots).some((slot) => slot.start_time >= slot.end_time)) {
      toast('Each availability window must end after it starts.', 'error');
      return;
    }
    setSaving(true);
    try {
      const values = Object.entries(slots).map(([weekday, slot]) => ({ weekday: Number(weekday), ...slot }));
      await saveMyAvailability(values, timeZone);
      toast('Weekly availability saved.');
      await load();
    } catch (error) { toast(toMessage(error), 'error'); }
    finally { setSaving(false); }
  };

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center gap-3 border-b border-line pb-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><CalendarClock className="h-5 w-5" /></span>
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-mute">Plan a session</p><h2 className="mt-0.5 text-xl font-extrabold tracking-tight">Weekly availability</h2></div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-neutral-700">Choose one regular time window for each day. Your available times are shared with people in your conversations so you can find a mutual slot.</p>
      <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-mute"><Clock3 className="h-3.5 w-3.5" />Times use {timeZone}</p>
      {loading ? <p className="py-5 text-sm text-mute">Loading your schedule…</p> : <>
        <div className="mt-4 divide-y divide-line rounded-2xl border border-line px-3">
          {DAYS.map((day, weekday) => {
            const slot = slots[weekday];
            return <div key={day} className="grid gap-2 py-3 sm:grid-cols-[minmax(110px,1fr)_1fr_1fr] sm:items-center">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={!!slot} onChange={(event) => setSlots((current) => {
                  const next = { ...current };
                  if (event.target.checked) next[weekday] = { start_time: '18:00', end_time: '20:00' };
                  else delete next[weekday];
                  return next;
                })} className="h-4 w-4 accent-neutral-900" />{day}
              </label>
              {slot ? <>
                <label className="text-xs font-medium text-mute">From<input type="time" value={slot.start_time} onChange={(event) => setSlots((current) => ({ ...current, [weekday]: { ...slot, start_time: event.target.value } }))} className="mt-1 block h-10 w-full rounded-lg border border-neutral-300 px-2 text-sm text-ink" /></label>
                <label className="text-xs font-medium text-mute">Until<input type="time" value={slot.end_time} onChange={(event) => setSlots((current) => ({ ...current, [weekday]: { ...slot, end_time: event.target.value } }))} className="mt-1 block h-10 w-full rounded-lg border border-neutral-300 px-2 text-sm text-ink" /></label>
              </> : <span className="text-sm text-mute sm:col-span-2">Not available</span>}
            </div>;
          })}
        </div>
        <div className="mt-4 flex justify-end"><Button loading={saving} onClick={() => void save()}>Save availability</Button></div>
      </>}
    </Card>
  );
}
