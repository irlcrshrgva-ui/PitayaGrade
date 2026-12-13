-- Apply after cloud-review.sql. Keep account details out of the public schema.
create function pitaya_private.ready_for_sync()
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users where id=auth.uid()
   and email_confirmed_at is not null and deleted_at is null
   and (invited_at is null or coalesce(encrypted_password,'')<>''));
$$;
revoke all on function pitaya_private.ready_for_sync() from public,anon;
grant execute on function pitaya_private.ready_for_sync() to authenticated;
create policy require_completed_setup on public.pitaya_records as restrictive for all to authenticated
 using ((select pitaya_private.ready_for_sync())) with check ((select pitaya_private.ready_for_sync()));
create policy require_completed_setup on public.pitaya_activity as restrictive for select to authenticated
 using ((select pitaya_private.ready_for_sync()));
alter policy pitaya_image_owner on storage.objects to authenticated
 using (bucket_id='pitaya-images' and (storage.foldername(name))[1]=(select auth.uid())::text and (select pitaya_private.ready_for_sync()))
 with check (bucket_id='pitaya-images' and (storage.foldername(name))[1]=(select auth.uid())::text and (select pitaya_private.ready_for_sync()));

create table pitaya_private.account_events (
 event_id bigint generated always as identity primary key,
 actor uuid not null, action text not null, description text not null,
 occurred timestamptz not null default now()
);
alter table pitaya_private.account_events enable row level security;
revoke all on pitaya_private.account_events from public,anon,authenticated;
create index account_events_time on pitaya_private.account_events(occurred desc);
create function pitaya_private.track_account_changes()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.invited_at is not null and (tg_op='INSERT' or new.invited_at is distinct from old.invited_at) then
  insert into pitaya_private.account_events(actor,action,description) values(new.id,'invitation','Invitation issued for account');
 end if;
 if tg_op='UPDATE' then
  if new.last_sign_in_at is not null and new.last_sign_in_at is distinct from old.last_sign_in_at then
   insert into pitaya_private.account_events(actor,action,description) values(new.id,'login','Account signed in');
  end if;
  if new.recovery_sent_at is not null and new.recovery_sent_at is distinct from old.recovery_sent_at then
   insert into pitaya_private.account_events(actor,action,description) values(new.id,'recovery','Account recovery requested');
  end if;
  if coalesce(new.encrypted_password,'')<>'' and new.encrypted_password is distinct from old.encrypted_password then
   insert into pitaya_private.account_events(actor,action,description) values(new.id,'password','Account password set or changed');
  end if;
 end if;
 return new;
exception when others then
 raise warning 'PitayaGrade account audit unavailable, SQLSTATE %',sqlstate;
 return new;
end $$;
revoke all on function pitaya_private.track_account_changes() from public,anon,authenticated;
create trigger pitaya_account_events after insert or update of invited_at,last_sign_in_at,recovery_sent_at,encrypted_password on auth.users
 for each row execute function pitaya_private.track_account_changes();

create or replace function pitaya_private.read_review(q text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not pitaya_private.ready_for_sync() or not exists (select 1 from pitaya_private.reviewers where account=auth.uid()) then
   return null;
 end if;
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.occurred desc,r.event_id desc),'[]'::jsonb)
 from (
   select e.*, case when a.account is null then 'Grower' else 'Administrator' end as role
   from (
     select 'record-'||id as event_id,owner_id as actor,created_at as occurred,
        'Scanner' as module,action,kind||' #'||record_id as description,'Success' as status
     from public.pitaya_activity
     union all
     select 'verified-'||id,id,email_confirmed_at,'Accounts','verified','Email address confirmed','Success'
     from auth.users where email_confirmed_at is not null and deleted_at is null
     union all
     select 'account-'||event_id,actor,occurred,'Accounts',action,description,'Success'
     from pitaya_private.account_events
   ) e left join pitaya_private.reviewers a on a.account=e.actor
   where position(lower(left(coalesce(q,''),100)) in lower(concat_ws(' ',e.actor,e.module,e.action,e.description,e.status,case when a.account is null then 'Grower' else 'Administrator' end)))>0
   order by occurred desc,event_id desc limit 100
 ) r);
end $$;
revoke all on function pitaya_private.read_review(text) from public,anon,authenticated;
grant execute on function pitaya_private.read_review(text) to authenticated;
