create table public.pitaya_records (
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check (kind in ('scan','rejection')),
 record_id text not null check (record_id ~ '^[a-zA-Z0-9_-]{1,120}$'),
 revision uuid not null,
 payload jsonb,
 changed_at timestamptz not null default now(),
 primary key(owner_id,kind,record_id),
 check (payload is null or (jsonb_typeof(payload)='object' and payload ? 'id' and
   coalesce(payload->>'id','')=record_id and octet_length(payload::text)<=524288))
);
create table public.pitaya_activity (
 id bigint generated always as identity primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 kind text not null, record_id text not null, action text not null,
 created_at timestamptz not null default now()
);
create index pitaya_activity_feed on public.pitaya_activity(owner_id,id);
alter table public.pitaya_records enable row level security;
alter table public.pitaya_activity enable row level security;
revoke all on public.pitaya_records,public.pitaya_activity from public,anon,authenticated;
grant select on public.pitaya_records,public.pitaya_activity to authenticated;
grant insert(kind,record_id,revision,payload), update(revision,payload) on public.pitaya_records to authenticated;
create policy owner_access on public.pitaya_records for all to authenticated
 using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
create policy own_activity on public.pitaya_activity for select to authenticated using (owner_id=(select auth.uid()));
create schema if not exists pitaya_private;
revoke all on schema pitaya_private from public,anon,authenticated;
create function pitaya_private.record_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or auth.uid()<>new.owner_id then raise exception 'invalid owner'; end if;
 if tg_op='UPDATE' and new.revision=old.revision then raise exception 'revision must change'; end if;
 new.changed_at=clock_timestamp();
 insert into public.pitaya_activity(owner_id,kind,record_id,action)
 values(new.owner_id,new.kind,new.record_id,case when new.payload is null then 'deleted' when tg_op='INSERT' then 'created' else 'updated' end);
 return new;
end $$;
revoke execute on function pitaya_private.record_event() from public,anon,authenticated;
create trigger record_event before insert or update on public.pitaya_records
 for each row execute function pitaya_private.record_event();
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values ('pitaya-images','pitaya-images',false,2097152,array['image/jpeg','image/png','image/webp']);
create policy pitaya_image_owner on storage.objects for all to authenticated
 using (bucket_id='pitaya-images' and (storage.foldername(name))[1]=(select auth.uid())::text)
 with check (bucket_id='pitaya-images' and (storage.foldername(name))[1]=(select auth.uid())::text);