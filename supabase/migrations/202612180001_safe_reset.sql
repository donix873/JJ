-- Compatible with Supabase safeupdate. Deletes only protocol stages.
create or replace function public.admin_control(p_action text,p_seconds integer default 43200) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if not exists(select 1 from administrators where user_id=auth.uid()) then raise exception 'NOT_AUTHORIZED'; end if;
 perform 1 from experiment where id=1 for update;
 if p_action='reset' and p_seconds in (60,43200) then
  delete from answers where stage between 1 and 3;
  delete from progress where stage between 1 and 3;
  delete from stages where number between 1 and 3;
  update experiment set current_stage=0,final_open=false,duration_seconds=p_seconds,generation=generation+1 where id=1;
 elsif p_action='final' then update experiment set final_open=true where id=1;
 else raise exception 'INVALID_ACTION'; end if;
end; $$;
