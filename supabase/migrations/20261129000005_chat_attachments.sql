-- SKILLEX: Private chat file attachments
-- Maximum upload size: 20 MB

-- 1. Private Storage bucket
insert into storage.buckets (
  id, name, public, file_size_limit
)
values (
  'chat-files', 'chat-files', false, 20971520
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit;

-- Support the composite foreign key.
create unique index if not exists messages_id_conversation_uidx
  on public.messages (id, conversation_id);

-- 2. Attachment metadata
create table public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  uploader_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 20971520),
  created_at timestamptz not null default now(),
  constraint message_attachments_message_conversation_fk
    foreign key (message_id, conversation_id)
    references public.messages(id, conversation_id)
    deferrable initially deferred
);

create index message_attachments_message_idx
  on public.message_attachments (message_id);

alter table public.message_attachments enable row level security;

grant select, insert, delete on public.message_attachments to authenticated;

create policy message_attachments_member_read
on public.message_attachments
for select to authenticated
using (public.is_conversation_member(conversation_id));

create policy message_attachments_sender_insert
on public.message_attachments
for insert to authenticated
with check (
  uploader_id = auth.uid()
  and public.can_message(conversation_id)
  and exists (
    select 1
    from public.messages m
    where m.id = message_id
      and m.conversation_id = conversation_id
      and m.sender_id = auth.uid()
  )
);

create policy message_attachments_sender_delete
on public.message_attachments
for delete to authenticated
using (
  uploader_id = auth.uid()
  and public.is_conversation_member(conversation_id)
);

-- 3. Private Storage access.
-- Path format: conversation_id/message_id/uploader_id/random-filename

create policy chat_files_member_read
on storage.objects
for select to authenticated
using (
  bucket_id = 'chat-files'
  and public.is_conversation_member(
    (storage.foldername(name))[1]::uuid
  )
);

create policy chat_files_member_insert
on storage.objects
for insert to authenticated
with check (
  bucket_id = 'chat-files'
  and (storage.foldername(name))[3] = auth.uid()::text
  and public.can_message(
    (storage.foldername(name))[1]::uuid
  )
);

create policy chat_files_owner_delete
on storage.objects
for delete to authenticated
using (
  bucket_id = 'chat-files'
  and (storage.foldername(name))[3] = auth.uid()::text
  and public.is_conversation_member(
    (storage.foldername(name))[1]::uuid
  )
);
