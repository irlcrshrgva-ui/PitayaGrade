-- One internal review reminder per invitation still pending after 24 hours. No email is sent.
create extension if not exists pg_cron;
create table pitaya_private.invitation_reminders (
 account uuid not null references auth.users(id) on delete cascade,
 invitation timestamptz not null,
 primary key(account,invitation)
);
alter table pitaya_private.invitation_reminders enable row level security;
revoke all on pitaya_private.invitation_reminders from public,anon,authenticated;
create function pitaya_private.review_pending_invitations() returns void
language sql security invoker set search_path='' as $$
 with due as (
 insert into pitaya_private.invitation_reminders(account,invitation)
 select id,invited_at from auth.users
 where invited_at <= now()-interval '24 hours' and deleted_at is null
 and coalesce(encrypted_password,'')=''
 on conflict do nothing returning account
 )
 insert into pitaya_private.account_events(actor,action,description)
 select account,'reminder','Invitation pending for at least one day. Check with the recipient.' from due;
$$;
revoke all on function pitaya_private.review_pending_invitations() from public,anon,authenticated;
select cron.schedule('pitaya-review-invitations','15 * * * *','select pitaya_private.review_pending_invitations()');
