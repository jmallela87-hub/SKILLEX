import { supabase } from '@/lib/supabase';
import { AppError, toMessage, unwrap } from '@/lib/errors';

const BUCKET = 'chat-files';
export const CHAT_FILE_MAX_BYTES = 20 * 1024 * 1024;

export interface MessageAttachment {
  id: string;
  message_id: string;
  conversation_id: string;
  uploader_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
}

function validateFile(file: File) {
  if (file.size === 0) throw new AppError('This file is empty.');
  if (file.size > CHAT_FILE_MAX_BYTES) {
    throw new AppError('Files must be 20 MB or smaller.');
  }
  if (!file.name || file.name.length > 255) {
    throw new AppError('File name must be 255 characters or fewer.');
  }
}

export async function uploadChatAttachment(
  conversationId: string,
  messageId: string,
  userId: string,
  file: File,
): Promise<MessageAttachment> {
  validateFile(file);

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-180);
  const path = `${conversationId}/${messageId}/${userId}/${crypto.randomUUID()}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false,
    });

  if (uploadError) throw new AppError(toMessage(uploadError));

  try {
    return unwrap(
      await supabase.from('message_attachments').insert({
        message_id: messageId,
        conversation_id: conversationId,
        uploader_id: userId,
        storage_path: path,
        file_name: file.name,
        mime_type: file.type || 'application/octet-stream',
        file_size: file.size,
      }).select('*').single(),
    ) as MessageAttachment;
  } catch (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw error;
  }
}

export async function getMessageAttachments(
  messageIds: string[],
): Promise<MessageAttachment[]> {
  if (!messageIds.length) return [];

  return unwrap(
    await supabase.from('message_attachments')
      .select('*')
      .in('message_id', messageIds)
      .order('created_at', { ascending: true }),
  ) as MessageAttachment[];
}

export async function downloadChatAttachment(
  attachment: MessageAttachment,
): Promise<Blob> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .download(attachment.storage_path);

  if (error) throw new AppError(toMessage(error));
  return data;
}

export async function deleteChatAttachment(
  attachment: MessageAttachment,
): Promise<void> {
  const { error } = await supabase.storage
    .from(BUCKET)
    .remove([attachment.storage_path]);

  if (error) throw new AppError(toMessage(error));

  unwrap(
    await supabase.from('message_attachments')
      .delete()
      .eq('id', attachment.id),
  );
}

export interface UploadedChatFile {
  storage_path: string;
  file_name: string;
  mime_type: string;
  file_size: number;
}

export async function uploadChatFile(
  conversationId: string,
  userId: string,
  file: File,
): Promise<UploadedChatFile> {
  validateFile(file);

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-180);
  const path = `${conversationId}/${crypto.randomUUID()}/${userId}/${crypto.randomUUID()}-${safeName}`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type || 'application/octet-stream',
    upsert: false,
  });

  if (error) throw new AppError(toMessage(error));

  return {
    storage_path: path,
    file_name: file.name,
    mime_type: file.type || 'application/octet-stream',
    file_size: file.size,
  };
}

export async function registerChatAttachment(
  messageId: string,
  conversationId: string,
  userId: string,
  file: UploadedChatFile,
): Promise<MessageAttachment> {
  return unwrap(
    await supabase.from('message_attachments').insert({
      message_id: messageId,
      conversation_id: conversationId,
      uploader_id: userId,
      ...file,
    }).select('*').single(),
  ) as MessageAttachment;
}

export async function removeUploadedChatFile(path: string): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) throw new AppError(toMessage(error));
}



export async function getChatAttachmentPreviewUrl(
  attachment: MessageAttachment,
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(attachment.storage_path, 600);

  if (error) throw new AppError(toMessage(error));
  return data.signedUrl;
}
