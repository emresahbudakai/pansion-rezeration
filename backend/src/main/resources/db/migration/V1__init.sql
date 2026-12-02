-- Initial schema. Ids are uuid; enums are text + check; times are timestamptz (UTC); money is minor units (bigint).
-- Foreign keys default to NO ACTION so booking history is never deleted silently;
-- only rows owned by a user (identities, tokens, devices, invite attempts) cascade.

create extension if not exists btree_gist;

create table app_user (
    id          uuid primary key default gen_random_uuid(),
    name        text not null,
    email       text,
    deleted_at  timestamptz,
    purge_after timestamptz,
    created_at  timestamptz not null default now()
);

create table auth_identity (
    id               uuid primary key default gen_random_uuid(),
    user_id          uuid not null references app_user (id) on delete cascade,
    provider         text not null check (provider in ('GOOGLE', 'APPLE', 'DEV')),
    provider_subject text not null,
    created_at       timestamptz not null default now(),
    unique (provider, provider_subject)
);
create index auth_identity_user_id_idx on auth_identity (user_id);

create table refresh_token (
    id         uuid primary key default gen_random_uuid(),
    user_id    uuid not null references app_user (id) on delete cascade,
    token_hash text not null unique,
    expires_at timestamptz not null,
    revoked_at timestamptz,
    created_at timestamptz not null default now()
);
create index refresh_token_user_id_idx on refresh_token (user_id);

create table pension (
    id               uuid primary key default gen_random_uuid(),
    name             text not null,
    country_code     char(2) not null,
    timezone         text not null,
    location_url     text,
    default_currency char(3) not null default 'TRY',
    morning_time     time not null default '08:00',
    evening_time     time not null default '21:00',
    deposit_tracking boolean not null default false,
    deleted_at       timestamptz,
    purge_after      timestamptz,
    created_at       timestamptz not null default now()
);

create table membership (
    id                    uuid primary key default gen_random_uuid(),
    user_id               uuid not null references app_user (id) on delete cascade,
    pension_id            uuid not null references pension (id),
    role                  text not null check (role in ('OWNER', 'EDITOR', 'VIEWER')),
    notifications_enabled boolean not null,
    created_at            timestamptz not null default now(),
    unique (user_id, pension_id)
);
create index membership_pension_id_idx on membership (pension_id);

create table invite_code (
    id         uuid primary key default gen_random_uuid(),
    pension_id uuid not null references pension (id),
    code       text not null unique,
    role       text not null check (role in ('EDITOR', 'VIEWER')),
    expires_at timestamptz not null,
    used_at    timestamptz,
    used_by    uuid references app_user (id),
    created_at timestamptz not null default now()
);
create index invite_code_pension_id_idx on invite_code (pension_id);
create index invite_code_used_by_idx on invite_code (used_by);

create table invite_attempt (
    id           uuid primary key default gen_random_uuid(),
    user_id      uuid not null references app_user (id) on delete cascade,
    attempted_at timestamptz not null default now(),
    success      boolean not null,
    created_at   timestamptz not null default now()
);
create index invite_attempt_user_id_attempted_at_idx on invite_attempt (user_id, attempted_at);

create table room_group (
    id         uuid primary key default gen_random_uuid(),
    pension_id uuid not null references pension (id),
    name       text not null,
    sort_order int not null default 0,
    is_default boolean not null default false,
    created_at timestamptz not null default now()
);
create index room_group_pension_id_idx on room_group (pension_id);
create unique index room_group_one_default_per_pension_idx on room_group (pension_id) where is_default;

create table room (
    id          uuid primary key default gen_random_uuid(),
    pension_id  uuid not null references pension (id),
    group_id    uuid not null references room_group (id),
    name        text not null,
    bed_count   int not null default 1 check (bed_count >= 1),
    sort_order  int not null default 0,
    archived_at timestamptz,
    created_at  timestamptz not null default now()
);
create index room_group_id_idx on room (group_id);
-- Also serves lookups by pension_id (leading column).
create unique index room_pension_id_lower_name_idx on room (pension_id, lower(name));

create table guest (
    id            uuid primary key default gen_random_uuid(),
    pension_id    uuid not null references pension (id),
    name          text not null,
    phone_e164    text,
    note          text,
    anonymized_at timestamptz,
    created_at    timestamptz not null default now(),
    -- phone is nullable so an anonymized guest can drop it; nulls never collide.
    unique (pension_id, phone_e164)
);

create table booking (
    id               uuid primary key default gen_random_uuid(),
    pension_id       uuid not null references pension (id),
    contact_guest_id uuid not null references guest (id),
    created_by       uuid not null references app_user (id),
    created_at       timestamptz not null default now()
);
create index booking_pension_id_idx on booking (pension_id);
create index booking_contact_guest_id_idx on booking (contact_guest_id);
create index booking_created_by_idx on booking (created_by);

create table stay (
    id                   uuid primary key default gen_random_uuid(),
    pension_id           uuid not null references pension (id),
    booking_id           uuid not null references booking (id),
    room_id              uuid not null references room (id),
    check_in             date not null,
    check_out            date not null,
    guest_count          int not null,
    status               text not null check (status in ('OPTION', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT', 'CANCELLED')),
    cancel_reason        text check (cancel_reason in ('CANCELLED', 'NO_SHOW', 'OPTION_RELEASED', 'OPTION_OVERRIDDEN')),
    option_expires_at    timestamptz,
    payment_received     boolean not null default false,
    deposit_received     boolean not null default false,
    deposit_amount_minor bigint check (deposit_amount_minor >= 0),
    currency             char(3),
    created_at           timestamptz not null default now(),
    updated_at           timestamptz not null default now(),
    updated_by           uuid not null references app_user (id),
    constraint stay_dates_check check (check_out > check_in),
    constraint stay_guest_count_check check (guest_count >= 1),
    constraint stay_option_expiry_check check (status <> 'OPTION' or option_expires_at is not null),
    -- Expired options still block until the cleanup job releases them (they are not CANCELLED).
    constraint stay_no_overlap exclude using gist (
        room_id with =, daterange(check_in, check_out, '[)') with &&
    ) where (status <> 'CANCELLED')
);
-- The exclusion constraint's gist index is partial (excludes CANCELLED), so it cannot serve room_id lookups;
-- this btree covers the FK and "stays of a room" queries.
create index stay_room_id_check_in_idx on stay (room_id, check_in);
create index stay_pension_id_check_in_idx on stay (pension_id, check_in);
create index stay_booking_id_idx on stay (booking_id);
create index stay_updated_by_idx on stay (updated_by);

create table audit_log (
    id          uuid primary key default gen_random_uuid(),
    pension_id  uuid not null references pension (id),
    user_id     uuid not null references app_user (id),
    entity_type text not null,
    entity_id   uuid not null,
    action      text not null,
    changes     jsonb,
    created_at  timestamptz not null default now()
);
create index audit_log_pension_id_created_at_idx on audit_log (pension_id, created_at);
create index audit_log_user_id_idx on audit_log (user_id);

create table device_token (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references app_user (id) on delete cascade,
    expo_token    text not null unique,
    platform      text not null check (platform in ('ios', 'android')),
    last_seen_at  timestamptz not null default now(),
    created_at    timestamptz not null default now()
);
create index device_token_user_id_idx on device_token (user_id);

create table notification_log (
    id         uuid primary key default gen_random_uuid(),
    pension_id uuid not null references pension (id),
    kind       text not null,
    ref_key    text not null,
    sent_at    timestamptz not null default now(),
    created_at timestamptz not null default now(),
    unique (pension_id, kind, ref_key)
);
