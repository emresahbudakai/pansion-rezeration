alter table refresh_token add column replaced_by_id uuid null references refresh_token (id);
create index refresh_token_replaced_by_id_idx on refresh_token (replaced_by_id);
