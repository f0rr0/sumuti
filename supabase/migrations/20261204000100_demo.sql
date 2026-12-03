begin;

create schema if not exists sumuti;
revoke all on schema sumuti from public;

create table sumuti.workspaces (
  id uuid primary key,
  staff_key uuid not null unique,
  guest_token uuid not null unique
);

create table sumuti.audit_events (
  workspace_id uuid not null references sumuti.workspaces (id),
  id integer not null check (id > 0),
  at text not null,
  actor text not null,
  payload text not null,
  previous_hash text not null,
  hash text not null,
  file_bytes bytea,
  primary key (workspace_id, id)
);

alter table sumuti.workspaces enable row level security;
alter table sumuti.audit_events enable row level security;

create function sumuti.prevent_audit_rewrite() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'The Sumuti audit trail is append-only';
end;
$$;

create trigger append_only_rows
  before update or delete on sumuti.audit_events
  for each row execute function sumuti.prevent_audit_rewrite();

create trigger append_only_table
  before truncate on sumuti.audit_events
  for each statement execute function sumuti.prevent_audit_rewrite();

commit;
