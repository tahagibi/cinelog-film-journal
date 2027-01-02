-- Only verified factors require a recent second step. A token refresh does not renew it.
create or replace function cinelog_internal.require_factor() returns void
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.role()='authenticated'
 and exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified')
 and (coalesce(auth.jwt()->>'aal','aal1')<>'aal2' or not exists(
   select from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]'::jsonb)) a
   where a->>'method' in ('totp','mfa/totp','phone','mfa/phone','webauthn','mfa/webauthn','recovery_code','mfa/recovery_code')
   and (a->>'timestamp')::numeric>extract(epoch from now()-interval '90 days')
 ))
 then raise insufficient_privilege using message='Second factor required'; end if;
end $$;
