-- Only record the account identifier. Session keys and device metadata stay in Auth.
create or replace function pitaya_private.log_session_end()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into pitaya_private.account_events(actor, action, description)
  values (old.user_id, 'session ended', 'Session ended (logout, expiry or revocation)');
  return old;
exception when others then
  -- Audit errors must not prevent a user from signing out.
  raise warning 'PitayaGrade session audit unavailable (%)', sqlstate;
  return old;
end $$;
revoke all on function pitaya_private.log_session_end() from public, anon, authenticated;
create trigger pitaya_session_end after delete on auth.sessions
for each row execute function pitaya_private.log_session_end();

