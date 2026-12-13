-- Run only in a test transaction as a database operator after applying all migrations.
begin;
do $$declare sample uuid:=gen_random_uuid();begin
 insert into auth.users(id,email,invited_at,email_confirmed_at) values(sample,sample::text||'@example.test',now(),now());
 perform set_config('request.jwt.claim.sub',sample::text,true);
 if pitaya_private.ready_for_sync() then raise exception 'pending setup granted';end if;
 update auth.users set encrypted_password='placeholder-never-committed',last_sign_in_at=now(),recovery_sent_at=now() where id=sample;
 if not pitaya_private.ready_for_sync() or (select count(*) from pitaya_private.account_events where actor=sample)<>4 then raise exception 'event or setup check failed';end if;
 if pitaya_private.read_review('') is not null then raise exception 'unexpected reviewer';end if;
 raise exception 'TEST_OK_ROLLBACK' using errcode='P1001';
exception when sqlstate 'P1001' then null; end$$;
select 'setup and audit tests passed' as result;
rollback;
begin;
do $$declare sample uuid:=gen_random_uuid();begin
 insert into auth.users(id,email,invited_at) values(sample,sample::text||'@example.test',now()-interval '2 days');
 perform pitaya_private.review_pending_invitations();
 perform pitaya_private.review_pending_invitations();
 if (select count(*) from pitaya_private.account_events where actor=sample and action='reminder')<>1 then raise exception 'duplicate or missing reminder';end if;
end $$;
select jobname,schedule,active,'single reminder after two passes' as result from cron.job where jobname='pitaya-review-invitations';
rollback;
begin;
do $$begin perform set_config('request.jwt.claim.sub',(select account::text from pitaya_private.reviewers limit 1),true);end$$;
set local role authenticated;
do $$
declare probe text:='check-'||gen_random_uuid()::text;
begin
 insert into public.pitaya_records(kind,record_id,revision,payload) values ('scan',probe,gen_random_uuid(),jsonb_build_object('id',probe));
 update public.pitaya_records set revision=gen_random_uuid(),payload=jsonb_build_object('id',probe,'notes','test') where record_id=probe;
 update public.pitaya_records set revision=gen_random_uuid(),payload=null where record_id=probe;
 if jsonb_array_length(public.pitaya_review(probe)) is distinct from 3 then raise exception 'audit failed';end if;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 if public.pitaya_review(probe) is not null or exists(select from public.pitaya_records where record_id=probe) or exists(select from public.pitaya_activity where record_id=probe) then raise exception 'isolation failed';end if;
end $$;
select '3 transaction events, reviewer search and unrelated account isolation passed' as result;
rollback;
