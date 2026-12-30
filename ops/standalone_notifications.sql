create table app_private.broadcasts(
 id uuid primary key default gen_random_uuid(),
 body text not null check(char_length(body) between 1 and 500),
 posted timestamptz not null default now()
);
create index broadcasts_latest on app_private.broadcasts(posted desc);
create table app_private.broadcast_reads(
 member uuid references auth.users on delete cascade,
 message uuid references app_private.broadcasts on delete cascade,
 primary key(member,message)
);
alter table app_private.broadcasts enable row level security;
alter table app_private.broadcast_reads enable row level security;
revoke all on app_private.broadcasts,app_private.broadcast_reads from public,anon,authenticated;

create function public.cl_broadcast(message_in uuid, body_in text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.cl_is_owner() then raise insufficient_privilege; end if;
 if message_in is null then
 insert into app_private.broadcasts(body) values(nullif(btrim(body_in),'')) returning id into message_in;
 insert into app_private.mod_history(actor,operation,target) values(auth.uid(),'broadcast',message_in);
 else
 delete from app_private.broadcasts where id=message_in;
 if not found then raise exception 'Not available';end if;
 insert into app_private.mod_history(actor,operation,target) values(auth.uid(),'withdraw_broadcast',message_in);
 end if;
end $$;
create function public.cl_read_broadcasts(ids uuid[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.cl_allowed() then raise insufficient_privilege;end if;
 insert into app_private.broadcast_reads(member,message)
 select u.id,b.id from auth.users u join app_private.broadcasts b on b.posted>=u.created_at
 where u.id=auth.uid() and b.id=any(ids[1:50]) on conflict do nothing;
end $$;
alter function public.cl_board() rename to cl_badge_board;
revoke execute on function public.cl_badge_board() from public,anon,authenticated;
create function public.cl_board() returns jsonb language plpgsql stable security definer set search_path=''
as $$declare b jsonb:=public.cl_badge_board();begin
 if not public.cl_allowed() then return b;end if;
 return b||jsonb_build_object('broadcasts',coalesce((select jsonb_agg(to_jsonb(t) order by t.posted desc) from (
 select n.id,n.body,n.posted,r.member is null as unread from app_private.broadcasts n
 join auth.users u on u.id=auth.uid() and n.posted>=u.created_at
 left join app_private.broadcast_reads r on r.message=n.id and r.member=u.id
 order by n.posted desc limit 50)t),'[]'::jsonb));
end $$;
revoke execute on function public.cl_board(),public.cl_broadcast(uuid,text),public.cl_read_broadcasts(uuid[]) from public,anon;
grant execute on function public.cl_board(),public.cl_broadcast(uuid,text),public.cl_read_broadcasts(uuid[]) to authenticated;
