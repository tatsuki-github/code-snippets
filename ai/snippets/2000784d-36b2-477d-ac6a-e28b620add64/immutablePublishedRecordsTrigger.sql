-- Published snapshots are immutable. A repository sync must create a new
-- version instead of changing records under an existing authorization epoch.
create function knowledge.guard_record() returns trigger language plpgsql security definer set search_path='' as $$
 declare v uuid;
 begin
  if TG_OP='DELETE' then v=old.version_id; else v=new.version_id; end if;
  if exists(select 1 from knowledge.versions where id=v and status='published') then
   raise exception 'Published records are immutable; publish a new version' using errcode='55000';
  end if;
  if TG_OP='DELETE' then return old; else return new; end if;
 end;
$$;
revoke all on function knowledge.guard_record() from public;
create trigger immutable_records before insert or update or delete on knowledge.records for each row execute function knowledge.guard_record();
-- Source publisher cannot change a published version back to staging.
create function knowledge.guard_version() returns trigger language plpgsql security definer set search_path='' as $$
 begin
  if old.status='published' then raise exception 'Published versions are immutable' using errcode='55000'; end if;
  return new;
 end;
$$;
revoke all on function knowledge.guard_version() from public;
create trigger immutable_version before update on knowledge.versions for each row execute function knowledge.guard_version();
