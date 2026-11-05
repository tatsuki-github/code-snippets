create function knowledge.guard_source() returns trigger language plpgsql security definer set search_path='' as $$
 begin
  if new.active_version is not null and not exists(select 1 from knowledge.versions v where v.id=new.active_version and v.source_id=new.id and v.status='published') then
   raise exception 'Only validated published versions can be activated' using errcode='55000';
  end if;
  return new;
 end;
$$;
revoke all on function knowledge.guard_source() from public;
create trigger published_source before insert or update on knowledge.sources for each row execute function knowledge.guard_source();
create or replace function knowledge.guard_record() returns trigger language plpgsql security definer set search_path='' as $$
 declare v uuid;
 begin
  if TG_OP='DELETE' then v=old.version_id; else v=new.version_id; end if;
  if exists(select 1 from knowledge.versions where id=v and status='published') or
   (TG_OP='UPDATE' and exists(select 1 from knowledge.versions where id=old.version_id and status='published')) then
   raise exception 'Published records are immutable; publish a new version' using errcode='55000';
  end if;
  if TG_OP='DELETE' then return old; else return new; end if;
 end;
$$;
