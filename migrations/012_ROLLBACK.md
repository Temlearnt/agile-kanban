# Rollback Guide: `012_production_upgrade.sql`

Jalankan perintah SQL berikut hanya jika Anda benar-benar perlu membatalkan perubahan dari `012_production_upgrade.sql`.

```sql
DROP TABLE IF EXISTS flowboard_sprint_snapshots;
DROP TABLE IF EXISTS flowboard_api_tokens;
DROP TABLE IF EXISTS flowboard_notification_channels;
DROP TABLE IF EXISTS flowboard_api_environments;

ALTER TABLE flowboard_api_collections
  DROP COLUMN IF EXISTS extract_var_name,
  DROP COLUMN IF EXISTS extract_json_path;

ALTER TABLE flowboard_item_attachments
  DROP CONSTRAINT IF EXISTS flowboard_item_attachments_size_check,
  DROP COLUMN IF EXISTS storage_provider,
  DROP COLUMN IF EXISTS object_key,
  DROP COLUMN IF EXISTS external_url;

ALTER TABLE flowboard_automation_rules
  DROP CONSTRAINT IF EXISTS flowboard_automation_rules_trigger_type_check;
```
