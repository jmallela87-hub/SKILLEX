import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, ChevronDown, Clock3, Send } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { getConversationAvailability, type AvailabilitySlot } from '@/services/availability';
import { sendMessage } from '@/services/messages';
import { toMessage } from '@/lib/errors';

type TimeWindow = { start: number; end: number };
const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function localTime(date: Date, zone: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return { weekday: WEEKDAY[value('weekday')], minutes: Number(value('hour')) * 60 + Number(value('minute')) };
}

function isAvailable(date: Date, slot: AvailabilitySlot, formatters: Map<string, Intl.DateTimeFormat>) {
  let formatter = formatters.get(slot.time_zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone: slot.time_zone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    formatters.set(slot.time_zone, formatter);
  }
  const parts = formatter.formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const weekday = WEEKDAY[value('weekday')];
  const minutes = Number(value('hour')) * 60 + Number(value('minute'));
  const start = Number(slot.start_time.slice(0, 2)) * 60 + Number(slot.start_time.slice(3, 5));
  const end = Number(slot.end_time.slice(0, 2)) * 60 + Number(slot.end_time.slice(3, 5));
  return weekday === slot.weekday && minutes >= start && minutes < end;
}

function getCommonWindows(mine: AvailabilitySlot[], theirs: AvailabilitySlot[]) {
  const myByDay = new Map(mine.map((slot) => [slot.weekday, slot]));
  const theirByDay = new Map(theirs.map((slot) => [slot.weekday, slot]));
  const zones = new Map<string, Intl.DateTimeFormat>();
  const windows: TimeWindow[] = [];
  let cursor = Math.ceil(Date.now() / (30 * 60_000)) * (30 * 60_000);
  const limit = cursor + 14 * 24 * 60 * 60_000;
  for (; cursor < limit; cursor += 30 * 60_000) {
    const date = new Date(cursor);
    const a = myByDay.get(localTime(date, mine[0]?.time_zone || 'UTC').weekday);
    const b = theirByDay.get(localTime(date, theirs[0]?.time_zone || 'UTC').weekday);
    const available = !!a && !!b && isAvailable(date, a, zones) && isAvailable(date, b, zones);
    const last = windows[windows.length - 1];
    if (available && last?.end === cursor) last.end += 30 * 60_000;
    else if (available) windows.push({ start: cursor, end: cursor + 30 * 60_000 });
  }
  return windows.filter((window) => window.end - window.start >= 30 * 60_000).slice(0, 8);
}

export function ConversationSchedule({ conversationId, userId, canMessage }: { conversationId: string; userId: string; canMessage: boolean }) {
  const toast = useToast();
  const [slots, setSlots] = useState<AvailabilitySlot[] | null>(null);
  const [sending, setSending] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const viewerZone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', []);
  const load = useCallback(async () => {
    try { setSlots(await getConversationAvailability(conversationId)); }
    catch (error) { setSlots([]); toast(toMessage(error), 'error'); }
  }, [conversationId, toast]);

  useEffect(() => { if (expanded) void load(); }, [expanded, load]);

  const mine = useMemo(() => (slots ?? []).filter((slot) => slot.user_id === userId), [slots, userId]);
  const theirs = useMemo(() => (slots ?? []).filter((slot) => slot.user_id !== userId), [slots]);
  const windows = useMemo(() => slots ? getCommonWindows(mine, theirs) : [], [mine, slots, theirs]);

  const display = (date: Date, zone: string) => new Intl.DateTimeFormat(undefined, {
    timeZone: zone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
  }).format(date);

  const suggest = async (window: TimeWindow, index: number) => {
    setSending(index);
    try {
      const start = new Date(window.start);
      const end = new Date(window.end);
      await sendMessage(conversationId, userId, `Suggested session time: ${display(start, viewerZone)} – ${new Intl.DateTimeFormat(undefined, { timeZone: viewerZone, hour: 'numeric', minute: '2-digit' }).format(end)}. Let me know if this works for you.`);
      toast('Time suggestion sent in chat.');
    } catch (error) { toast(toMessage(error), 'error'); }
    finally { setSending(null); }
  };

  return (
    <section className="relative z-10 mx-3 mt-2 shrink-0 rounded-xl border border-line bg-white px-3 py-2 sm:mx-6 sm:mt-2">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="flex w-full items-center gap-2 text-left">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700"><CalendarClock className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">Find a session time</span>
        <span className="hidden text-xs text-mute sm:inline">Weekly overlap</span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {expanded && <div className="mt-2 border-t border-line pt-2">
        <p className="mb-2 text-xs text-mute">Overlapping weekly availability for the next 14 days.</p>
        {slots === null ? <p className="text-sm text-mute">Checking availability…</p>
          : !theirs.length || !mine.length ? <p className="text-sm text-neutral-700">Both people need to set weekly availability in their profile to see matching times.</p>
            : !windows.length ? <p className="text-sm text-neutral-700">No matching times found in the next two weeks. Update your weekly availability to find a time.</p>
              : <div className="grid gap-2 sm:grid-cols-2">
                {windows.map((window, index) => <div key={window.start} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-soft px-3 py-2.5">
                  <span className="inline-flex min-w-0 items-start gap-2 text-xs font-medium leading-relaxed"><Clock3 className="mt-0.5 h-4 w-4 shrink-0" /><span>{display(new Date(window.start), viewerZone)}<br />to {display(new Date(window.end), viewerZone)}</span></span>
                  <Button size="sm" variant="secondary" loading={sending === index} disabled={!canMessage || sending !== null} icon={<Send className="h-3.5 w-3.5" />} onClick={() => void suggest(window, index)}>Suggest</Button>
                </div>)}
              </div>}
      </div>}
    </section>
  );
}
