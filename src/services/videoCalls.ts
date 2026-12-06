import { supabase } from '@/lib/supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';

let listenerSequence = 0;

function uniqueListenerTopic(name: string): string {
  listenerSequence += 1;
  return `${name}:${Date.now().toString(36)}-${listenerSequence.toString(36)}`;
}

export type VideoCallStatus =
  | 'ringing'
  | 'accepted'
  | 'rejected'
  | 'missed'
  | 'cancelled'
  | 'ended'
  | 'failed';

export interface VideoCall {
  id: string;
  conversation_id: string;
  caller_id: string;
  receiver_id: string;
  status: VideoCallStatus;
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

export async function createVideoCall(conversationId: string): Promise<string> {
  return unwrap(await supabase.rpc('create_video_call', {
    p_conversation: conversationId,
  })) as string;
}

export async function respondVideoCall(callId: string, accept: boolean): Promise<void> {
  unwrap(await supabase.rpc('respond_video_call', {
    p_call: callId,
    p_accept: accept,
  }));
}

export async function endVideoCall(
  callId: string,
  reason: 'ended' | 'network_error' | 'connection_lost' | 'timeout' | 'cancelled' = 'ended',
): Promise<void> {
  unwrap(await supabase.rpc('end_video_call', {
    p_call: callId,
    p_reason: reason,
  }));
}

export async function getMyVideoCalls(): Promise<VideoCall[]> {
  return (unwrap(await supabase.rpc('get_my_video_calls')) as VideoCall[]) ?? [];
}

export async function getConversationVideoCalls(conversationId: string): Promise<VideoCall[]> {
  return unwrap(
    await supabase
      .from('video_calls')
      .select('id,conversation_id,caller_id,receiver_id,status,created_at,accepted_at,ended_at,duration_seconds,end_reason')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true }),
  ) as VideoCall[];
}

export function subscribeToConversationVideoCalls(
  conversationId: string,
  onChange: (call: VideoCall) => void,
): RealtimeChannel {
  return supabase
    .channel(uniqueListenerTopic(`conversation-video-calls:${conversationId}`))
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'video_calls',
      filter: `conversation_id=eq.${conversationId}`,
    }, (payload) => onChange(payload.new as VideoCall))
    .subscribe();
}

export async function getVideoCall(callId: string): Promise<VideoCall> {
  return unwrap(
    await supabase.from('video_calls').select('*').eq('id', callId).single(),
  ) as VideoCall;
}

export function subscribeToIncomingVideoCalls(
  userId: string,
  onCall: (call: VideoCall) => void,
): RealtimeChannel {
  return supabase
    .channel(uniqueListenerTopic(`incoming-video-calls:${userId}`))
    .on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'video_calls',
      filter: `receiver_id=eq.${userId}`,
    }, (payload) => onCall(payload.new as VideoCall))
    .subscribe();
}

export function subscribeToVideoCallUpdates(
  callId: string,
  onUpdate: (call: VideoCall) => void,
  subscribeImmediately = true,
): RealtimeChannel {
  const channel = supabase
    .channel(uniqueListenerTopic(`video-call-status:${callId}`))
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'video_calls',
      filter: `id=eq.${callId}`,
    }, (payload) => onUpdate(payload.new as VideoCall));
  return subscribeImmediately ? channel.subscribe() : channel;
}

export function createVideoCallSignalChannel(callId: string): RealtimeChannel {
  return supabase.channel(`video-call:${callId}`, {
    config: { private: true },
  });
}

export async function sendVideoCallSignal(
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
    throw new Error(`Failed to send video-call signal: ${result}`);
  }
}

export function removeVideoCallChannel(channel: RealtimeChannel): void {
  void supabase.removeChannel(channel);
}

export function waitForVideoCallSignalChannel(channel: RealtimeChannel): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      void channel.unsubscribe();
      reject(new Error('Video-call signalling timed out. Check your connection and try again.'));
    }, 12_000);

    const finish = (error?: Error) => {
      window.clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    };

    channel.subscribe((status, error) => {
      if (status === 'SUBSCRIBED') {
        finish();
      } else if (
        status === 'CHANNEL_ERROR' ||
        status === 'TIMED_OUT' ||
        status === 'CLOSED'
      ) {
        finish(error ?? new Error(`Video-call signalling channel: ${status}`));
      }
    });
  });
}
