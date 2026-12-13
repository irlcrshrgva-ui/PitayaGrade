-- Hosted audit reader. Assign reviewers by verified user UUID outside the repository.
create table pitaya_private.reviewers (
  account uuid primary key references auth.users(id) on delete cascade
);
alter table pitaya_private.reviewers enable row level security;
revoke all on pitaya_private.reviewers from public,anon,authenticated;
create function pitaya_private.read_review(q text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists (select 1 from pitaya_private.reviewers where account=auth.uid()) then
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
   ) e left join pitaya_private.reviewers a on a.account=e.actor
   where position(lower(left(coalesce(q,''),100)) in lower(concat_ws(' ',e.actor,e.module,e.action,e.description,e.status,case when a.account is null then 'Grower' else 'Administrator' end)))>0
   order by occurred desc,event_id desc limit 100
 ) r);
end $$;
revoke all on function pitaya_private.read_review(text) from public,anon,authenticated;
grant usage on schema pitaya_private to authenticated;
grant execute on function pitaya_private.read_review(text) to authenticated;
create function public.pitaya_review(q text default '') returns jsonb
language sql stable security invoker set search_path='' as $$
 select pitaya_private.read_review(q);
$$;
revoke all on function public.pitaya_review(text) from public,anon;
grant execute on function public.pitaya_review(text) to authenticated;
