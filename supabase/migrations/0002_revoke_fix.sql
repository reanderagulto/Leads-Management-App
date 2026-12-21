-- without its own check, the update policy also rejects the revoked row
alter policy edit on api_keys with check (manages(website_id));
