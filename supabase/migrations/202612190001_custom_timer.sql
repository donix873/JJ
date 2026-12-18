-- Admin-controlled remaining time. Participant answers and timestamps stay intact.
alter table public.experiment drop constraint experiment_duration_seconds_check;
alter table public.experiment add constraint experiment_duration_seconds_check check(duration_seconds between 60 and 604800);
create or replace function public.admin_control(p_action text,p_seconds integer default 43200) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare e experiment;
begin
 if not exists(select 1 from administrators where user_id=auth.uid()) then raise exception 'NOT_AUTHORIZED'; end if;
 select * into e from experiment where id=1 for update;
 if p_action in ('reset','timer') and (p_seconds is null or p_seconds<60 or p_seconds>604800) then raise exception 'INVALID_DURATION'; end if;
 if p_action='reset' then
  delete from answers where stage between 1 and 3;
  delete from progress where stage between 1 and 3;
  delete from stages where number between 1 and 3;
  update experiment set current_stage=0,final_open=false,duration_seconds=p_seconds,generation=generation+1 where id=1;
 elsif p_action='timer' then
  if e.final_open then raise exception 'LOCKED'; end if;
  update experiment set duration_seconds=p_seconds where id=1;
  update stages set deadline=clock_timestamp()+make_interval(secs=>p_seconds) where number=e.current_stage;
 elsif p_action='final' then update experiment set final_open=true where id=1;
 else raise exception 'INVALID_ACTION'; end if;
end; $$;
