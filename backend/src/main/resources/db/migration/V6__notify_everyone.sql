-- Notifications can no longer be switched off in the app: everyone gets them.
update membership set notifications_enabled = true;
