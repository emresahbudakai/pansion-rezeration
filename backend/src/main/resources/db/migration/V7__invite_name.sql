-- Who an invite is for (optional, shown in the team list).
alter table invite_code add column name varchar(60);
