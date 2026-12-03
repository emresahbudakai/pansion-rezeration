-- Booking-core hardening: cancel bookkeeping, pension-scoped foreign keys, guest search.

create extension if not exists pg_trgm;

-- Cancel rules: a CANCELLED stay always has a reason and the status it had before; other stays have neither.
alter table stay add column status_before_cancel text
    constraint stay_status_before_cancel_values_check
    check (status_before_cancel in ('OPTION', 'CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT'));

-- V1's inline cancel_reason value check took the auto name stay_cancel_reason_check; free it for the new rule.
alter table stay rename constraint stay_cancel_reason_check to stay_cancel_reason_values_check;

-- Normalise any pre-existing rows so the new checks can be added.
update stay set cancel_reason = coalesce(cancel_reason, 'CANCELLED'),
                status_before_cancel = 'CONFIRMED'
 where status = 'CANCELLED';
update stay set cancel_reason = null where status <> 'CANCELLED';

alter table stay
    add constraint stay_cancel_reason_check check ((status = 'CANCELLED') = (cancel_reason is not null)),
    add constraint stay_status_before_cancel_check check ((status = 'CANCELLED') = (status_before_cancel is not null));

-- Pension ownership enforced by composite foreign keys.
alter table room    add constraint room_id_pension_id_key    unique (id, pension_id);
alter table guest   add constraint guest_id_pension_id_key   unique (id, pension_id);
alter table booking add constraint booking_id_pension_id_key unique (id, pension_id);

alter table stay drop constraint stay_room_id_fkey;
alter table stay drop constraint stay_booking_id_fkey;
alter table booking drop constraint booking_contact_guest_id_fkey;

alter table stay
    add constraint stay_room_pension_fk    foreign key (room_id, pension_id)    references room (id, pension_id),
    add constraint stay_booking_pension_fk foreign key (booking_id, pension_id) references booking (id, pension_id);
alter table booking
    add constraint booking_guest_pension_fk foreign key (contact_guest_id, pension_id) references guest (id, pension_id);

-- Guest search column: Turkish-folded name (same expression as TextFold.fold).
alter table guest add column name_search text;
update guest set name_search = lower(translate(name, 'ÇĞİIÖŞÜçğıöşü', 'cgiiosucgiosu'));
alter table guest alter column name_search set not null;
create index guest_name_search_trgm_idx on guest using gin (name_search gin_trgm_ops);

-- "Last change" lookup per entity.
create index audit_log_entity_idx on audit_log (entity_type, entity_id, created_at desc);
