revoke create on schema public from public, anon, authenticated;
-- All participant mutations serialize on the singleton experiment row.
create table public.participants (
 user_id uuid primary key references auth.users(id) on delete cascade,
 number smallint unique not null check (number in (1,2))
);
create table public.administrators (user_id uuid primary key references auth.users(id) on delete cascade);
create table public.experiment (
 id integer primary key check (id=1), current_stage integer not null default 0 check(current_stage between 0 and 3),
 duration_seconds integer not null default 43200 check(duration_seconds in (60,43200)),
 final_open boolean not null default false, generation integer not null default 1
);
insert into public.experiment(id) values(1);
create table public.stages (
 number integer primary key check(number between 1 and 3), opened_at timestamptz not null, deadline timestamptz not null
);
create table public.answers (
 user_id uuid references public.participants(user_id) on delete cascade,
 stage integer check(stage between 1 and 3), body text not null default '' check(length(body)<=20000),
 first_event_seen boolean not null default false, accepted_at timestamptz,
 revision integer not null default 0, updated_at timestamptz not null default now(), primary key(user_id,stage)
);
create table public.progress (
 participant smallint check(participant in (1,2)), stage integer check(stage between 1 and 3),
 accepted_at timestamptz not null, primary key(participant,stage)
);
alter table public.participants enable row level security;
alter table public.administrators enable row level security;
alter table public.experiment enable row level security;
alter table public.stages enable row level security;
alter table public.answers enable row level security;
alter table public.progress enable row level security;
create function public.is_member() returns boolean language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select exists(select 1 from participants where user_id=auth.uid()) or exists(select 1 from administrators where user_id=auth.uid());
$$;
revoke all on function public.is_member() from public;
grant execute on function public.is_member() to authenticated;
create policy own_identity on public.participants for select to authenticated using(user_id=auth.uid());
create policy own_admin on public.administrators for select to authenticated using(user_id=auth.uid());
create policy own_answers on public.answers for select to authenticated using(user_id=auth.uid());
create policy member_state on public.experiment for select to authenticated using(public.is_member());
create policy member_stages on public.stages for select to authenticated using(public.is_member());
create policy member_progress on public.progress for select to authenticated using(public.is_member());
revoke all on public.participants,public.administrators,public.experiment,public.stages,public.answers,public.progress from anon, authenticated;
grant select on public.participants,public.administrators,public.experiment,public.stages,public.answers,public.progress to authenticated;
grant all on public.participants,public.administrators,public.experiment,public.stages,public.answers,public.progress to service_role;

create function public.protocol_state() returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare e experiment; p integer; a boolean;
begin
 select number into p from participants where user_id=auth.uid();
 select exists(select 1 from administrators where user_id=auth.uid()) into a;
 if p is null and not a then raise exception 'NOT_AUTHORIZED'; end if;
 select * into e from experiment where id=1 for update;
 if e.current_stage=0 and not e.final_open and p is not null and (select count(*) from participants)=2 then
  update experiment set current_stage=1 where id=1 returning * into e;
  insert into stages values(1,clock_timestamp(),clock_timestamp()+make_interval(secs=>e.duration_seconds));
 end if;
 return jsonb_build_object('server_time',clock_timestamp(),'participant',p,'admin',a,'experiment',to_jsonb(e),
 'stages',coalesce((select jsonb_agg(s order by number) from stages s),'[]'::jsonb),
 'answers',coalesce((select jsonb_agg(x order by stage) from answers x where user_id=auth.uid()),'[]'::jsonb),
 'progress',coalesce((select jsonb_agg(x order by stage,participant) from progress x),'[]'::jsonb));
end; $$;

create function public.write_answer(p_stage integer,p_body text,p_revision integer,p_generation integer,p_submit boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare e experiment; a answers; n integer; outcome text; cutoff timestamptz;
begin
 select number into n from participants where user_id=auth.uid();
 if n is null then raise exception 'NOT_AUTHORIZED'; end if;
 select * into e from experiment where id=1 for update;
 if e.generation is distinct from p_generation then raise exception 'RESET'; end if;
 -- Retries of an accepted submission are idempotent, including after advancement.
 select * into a from answers where user_id=auth.uid() and stage=p_stage;
 if a.accepted_at is not null then return jsonb_build_object('outcome','accepted','answer',to_jsonb(a)); end if;
 if e.final_open or p_stage is distinct from e.current_stage or p_stage=0 then raise exception 'LOCKED'; end if;
 select deadline into cutoff from stages where number=p_stage;
 if cutoff is null or clock_timestamp()>=cutoff then raise exception 'EXPIRED'; end if;
 if p_body is null or length(p_body)>20000 then raise exception 'INVALID_ANSWER'; end if;
 if p_submit and p_body !~ '[^[:space:]]' then raise exception 'EMPTY_ANSWER'; end if;
 if coalesce(a.revision,0) is distinct from p_revision then raise exception 'CONFLICT'; end if;
 insert into answers(user_id,stage) values(auth.uid(),p_stage) on conflict do nothing;
 update answers set body=p_body,revision=revision+1,updated_at=clock_timestamp() where user_id=auth.uid() and stage=p_stage returning * into a;
 outcome:='saved';
 if p_submit then
  if p_stage=1 and not a.first_event_seen then
   update answers set first_event_seen=true where user_id=auth.uid() and stage=p_stage returning * into a;
   outcome:='story';
  else
   update answers set accepted_at=clock_timestamp() where user_id=auth.uid() and stage=p_stage returning * into a;
   insert into progress values(n,p_stage,a.accepted_at) on conflict do nothing;
   outcome:='accepted';
   if (select count(*) from progress where stage=p_stage)=2 then
    if p_stage=3 then update experiment set final_open=true where id=1;
    else
     update experiment set current_stage=p_stage+1 where id=1;
     insert into stages values(p_stage+1,clock_timestamp(),clock_timestamp()+make_interval(secs=>e.duration_seconds));
    end if;
   end if;
  end if;
 end if;
 return jsonb_build_object('outcome',outcome,'answer',to_jsonb(a));
end; $$;

create function public.admin_control(p_action text,p_seconds integer default 43200) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if not exists(select 1 from administrators where user_id=auth.uid()) then raise exception 'NOT_AUTHORIZED'; end if;
 perform 1 from experiment where id=1 for update;
 if p_action='reset' and p_seconds in (60,43200) then
  delete from answers; delete from progress; delete from stages;
  update experiment set current_stage=0,final_open=false,duration_seconds=p_seconds,generation=generation+1 where id=1;
 elsif p_action='final' then update experiment set final_open=true where id=1;
 else raise exception 'INVALID_ACTION'; end if;
end; $$;
revoke all on function public.protocol_state(),public.write_answer(integer,text,integer,integer,boolean),public.admin_control(text,integer) from public;
grant execute on function public.protocol_state(),public.write_answer(integer,text,integer,integer,boolean),public.admin_control(text,integer) to authenticated;
-- Publish only non-sensitive state. Answers never enter the shared channel.
alter publication supabase_realtime add table public.experiment,public.progress;
