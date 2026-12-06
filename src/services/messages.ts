import { supabase } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import type { ConversationRow, Message } from '@/types';
import type { RealtimeChannel } from '@supabase/supabase-js';

export const MESSAGE_PAGE = 50;

export async function getMyConversations(): Promise<ConversationRow[]> {
  return (unwrap(await supabase.rpc('get_my_conversations')) as ConversationRow[]) ?? [];
}

/** Newest-first page, returned oldest-first for rendering. */
export async function getMessages(conversationId: string, before?: string): Promise<Message[]> {
  let q = supabase.from('messages').select('id,conversation_id,sender_id,body,created_at')
    .eq('conversation_id', conversationId).order('created_at', { ascending: false }).limit(MESSAGE_PAGE);
  if (before) q = q.lt('created_at', before);
  const rows = unwrap(await q) as Message[];
  return rows.reverse();
}

export async function sendMessage(conversationId: string, senderId: string, body: string): Promise<Message> {
  const text = body.trim();
  if (!text) throw new Error('Message is empty.');
  if (text.length > 4000) throw new Error('Message is too long (max 4000 characters).');
  return unwrap(await supabase.from('messages').insert({ conversation_id: conversationId, sender_id: senderId, body: text })
    .select('id,conversation_id,sender_id,body,created_at').single()) as Message;
}

export async function markRead(conversationId: string) {
  unwrap(await supabase.rpc('mark_conversation_read', { p_conversation: conversationId }));
}

export async function getUnreadCount(): Promise<number> {
  return Number(unwrap(await supabase.rpc('get_unread_message_count')) ?? 0);
}

/** Realtime: new rows in `messages` the user is allowed to read (RLS-filtered by Supabase). */
export function subscribeToMessages(onInsert: (m: Message) => void, conversationId?: string): RealtimeChannel {
  return supabase
    .channel(`messages:${conversationId ?? 'all'}:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'messages',
      ...(conversationId ? { filter: `conversation_id=eq.${conversationId}` } : {}),
    }, (payload) => onInsert(payload.new as Message))
    .subscribe();
}
