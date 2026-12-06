import { supabase } from '@/lib/supabase';
import { AppError, toMessage, unwrap } from '@/lib/errors';

export interface AvailabilitySlot {
  user_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
  time_zone: string;
}

export type AvailabilityInput = Pick<AvailabilitySlot, 'weekday' | 'start_time' | 'end_time'>;

export async function getMyAvailability(userId: string): Promise<AvailabilitySlot[]> {
  const { data, error } = await supabase.from('weekly_availability').select('*').eq('user_id', userId).order('weekday');
  if (error) throw new AppError(toMessage(error));
  return (data ?? []) as AvailabilitySlot[];
}

export async function saveMyAvailability(slots: AvailabilityInput[], timeZone: string): Promise<void> {
  unwrap(await supabase.rpc('save_weekly_availability', {
    p_slots: slots.map((slot) => ({ ...slot, time_zone: timeZone })),
  }));
}

export async function getConversationAvailability(conversationId: string): Promise<AvailabilitySlot[]> {
  return (unwrap(await supabase.rpc('get_conversation_availability', { p_conversation: conversationId })) as AvailabilitySlot[]) ?? [];
}
