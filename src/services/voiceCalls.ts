import { supabase } from '@/lib/supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';

let listenerSequence = 0;
function uniqueListenerTopic(name: string): string {
  listenerSequence += 1;
  return `${name}:${Date.now().toString(36)}-${listenerSequence.toString(36)}`;
}

export type VoiceCallStatus =
  | 'ringing'
  | 'accepted'
  | 'rejected'
  | 'missed'
  | 'cancelled'
  | 'ended'
  | 'failed';

export interface VoiceCall {
  id: string;
  conversation_id: string;
  caller_id: string;
  receiver_id: string;
  status: VoiceCallStatus;
  created_at: string;
  accepted_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  end_reason: string | null;
}

function unwrap<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export async function createVoiceCall(conversationId: string): Promise<string> {
  return unwrap(await supabase.rpc('create_voice_call', {
    p_conversation: conversationId,
  })) as string;
}

export async function respondVoiceCall(callId: string, accept: boolean): Promise<void> {
  unwrap(await supabase.rpc('respond_voice_call', {
    p_call: callId,
    p_accept: accept,
  }));
}

export async function endVoiceCall(
  callId: string,
  reason: 'ended' | 'network_error' | 'connection_lost' | 'timeout' | 'cancelled' = 'ended',
): Promise<void> {
  unwrap(await supabase.rpc('end_voice_call', {
    p_call: callId,
    p_reason: reason,
  }));
}

export async function getMyVoiceCalls(): Promise<VoiceCall[]> {
  return (unwrap(await supabase.rpc('get_my_voice_calls')) as VoiceCall[]) ?? [];
}

export function subscribeToIncomingCalls(
  userId: string,
  onCall: (call: VoiceCall) => void,
): RealtimeChannel {
  return supabase
    .channel(uniqueListenerTopic(`incoming-calls:${userId}`))
    .on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'voice_calls',
      filter: `receiver_id=eq.${userId}`,
    }, (payload) => onCall(payload.new as VoiceCall))
    .subscribe();
}

export function subscribeToCallUpdates(
  callId: string,
  onUpdate: (call: VoiceCall) => void,
): RealtimeChannel {
  return supabase
    .channel(uniqueListenerTopic(`voice-call-status:${callId}`))
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'voice_calls',
      filter: `id=eq.${callId}`,
    }, (payload) => onUpdate(payload.new as VoiceCall));
}

export function createCallSignalChannel(callId: string): RealtimeChannel {
  return supabase.channel(`voice-call:${callId}`, {
    config: { private: true },
  });
}

export async function sendCallSignal(
  channel: RealtimeChannel,
  event: 'offer' | 'answer' | 'ice-candidate',
  payload: unknown,
): Promise<void> {
  const result = await channel.send({
    type: 'broadcast',
    event,
    payload,
  });

  if (result !== 'ok') {
    throw new Error(`Failed to send call signal: ${result}`);
  }
}

export function removeCallChannel(channel: RealtimeChannel): void {
  void supabase.removeChannel(channel);
}

export function waitForCallSignalChannel(channel: RealtimeChannel): Promise<void> {
  return new Promise((resolve, reject) => {
    channel.subscribe((status, error) => {
      if (status === 'SUBSCRIBED') {
        resolve();
      } else if (
        status === 'CHANNEL_ERROR' ||
        status === 'TIMED_OUT' ||
        status === 'CLOSED'
      ) {
        reject(error ?? new Error(`Call signalling channel: ${status}`));
      }
    });
  });
}

export async function getVoiceCall(callId: string): Promise<VoiceCall> {
  return unwrap(
    await supabase
      .from('voice_calls')
      .select('*')
      .eq('id', callId)
      .single(),
  ) as VoiceCall;
}

export async function getConversationVoiceCalls(conversationId: string): Promise<VoiceCall[]> {
  return unwrap(
    await supabase
      .from('voice_calls')
      .select('id,conversation_id,caller_id,receiver_id,status,created_at,accepted_at,ended_at,duration_seconds,end_reason')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true }),
  ) as VoiceCall[];
}

export function subscribeToConversationCalls(
  conversationId: string,
  onChange: (call: VoiceCall) => void,
): RealtimeChannel {
  return supabase
    .channel(uniqueListenerTopic(`conversation-calls:${conversationId}`))
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'voice_calls',
      filter: `conversation_id=eq.${conversationId}`,
    }, (payload) => {
      onChange(payload.new as VoiceCall);
    })
    .subscribe();
}
