alter table refresh_token add column replaced_by_id uuid null references refresh_token (id);
