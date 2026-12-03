-- Plan 3: scheduler, auto check-out and Expo push.

-- device_token.platform: uppercase only. The V1 check is inline and unnamed, so find it in the catalog.
do $$
declare
    c text;
begin
    for c in
        select conname from pg_constraint
        where conrelid = 'device_token'::regclass and contype = 'c'
          and pg_get_constraintdef(oid) like '%platform%'
    loop
        execute format('alter table device_token drop constraint %I', c);
    end loop;
end $$;
update device_token set platform = upper(platform);
alter table device_token
    add constraint device_token_platform_check check (platform in ('IOS', 'ANDROID'));

-- null user_id = change made by the system (auto check-out).
alter table audit_log alter column user_id drop not null;

-- notification_log.kind was unconstrained in V1.
alter table notification_log
    add constraint notification_log_kind_check
    check (kind in ('MORNING', 'EVENING', 'UNPAID', 'OPTION_EXPIRED'));

-- Expo push tickets awaiting a receipt check.
create table push_ticket (
    id         text primary key,
    expo_token text not null,
    created_at timestamptz not null default now()
);
create index push_ticket_created_at_idx on push_ticket (created_at);

-- Scheduler lookups only touch a small slice of stays.
create index stay_checked_in_check_out_idx on stay (check_out) where status = 'CHECKED_IN';
create index stay_option_expires_at_idx on stay (option_expires_at) where status = 'OPTION';
