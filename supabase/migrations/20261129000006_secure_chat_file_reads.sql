-- Only allow conversation members to download registered attachments.
drop policy if exists chat_files_member_read on storage.objects;

create policy chat_files_member_read
on storage.objects
for select to authenticated
using (
  bucket_id = 'chat-files'
  and exists (
    select 1
    from public.message_attachments a
    where a.storage_path = storage.objects.name
      and a.conversation_id = (storage.foldername(storage.objects.name))[1]::uuid
  )
);
