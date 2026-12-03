-- Optimistic locking for stay: JPA writes check and bump the version, so a stale write cannot undo a
-- concurrent cancel or edit (409 STAY_CHANGED).
alter table stay add column version bigint not null default 0;
