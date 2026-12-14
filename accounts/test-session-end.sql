-- Requires an existing authorized reviewer. Disposable fixture only.
begin;
do $check$
declare sample uuid := gen_random_uuid(); sid uuid := gen_random_uuid();
begin
  insert into auth.users(id,email,email_confirmed_at)
    values(sample,sample::text||'@example.test',now());
  insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,sample,now(),now());
  delete from auth.sessions where id=sid and user_id=sample;
  if (select count(*) from pitaya_private.account_events where actor=sample and action='session ended')<>1
    then raise exception 'session event missing or duplicated'; end if;
  perform set_config('request.jwt.claim.sub',sample::text,true);
  if pitaya_private.read_review('logout') is not null then raise exception 'review leaked'; end if;
  if has_function_privilege('authenticated','pitaya_private.log_session_end()','execute') then raise exception 'unexpected direct access'; end if;
  perform set_config('request.jwt.claim.sub',(select account::text from pitaya_private.reviewers limit 1),true);
  if coalesce(jsonb_array_length(pitaya_private.read_review('logout')),0)<1 then raise exception 'reviewer missing row'; end if;
  if exists(select 1 from jsonb_array_elements(pitaya_private.read_review('logout')) x where x::text like '%'||sid::text||'%') then raise exception 'private session exposed'; end if;
  raise exception 'discard test fixture' using errcode='P1001';
exception when sqlstate 'P1001' then null;
end $check$;
select 'session end captured once and restricted access checked' as result;
rollback;
