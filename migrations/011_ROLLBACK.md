# Rollback Guide: `011_enterprise_features.sql`

If you need to revert Migration 011 after creating a backup:

```sql
DROP TABLE IF EXISTS flowboard_doc_comments;
DROP TABLE IF EXISTS flowboard_signoffs;
DROP TABLE IF EXISTS flowboard_automation_rules;
DROP TABLE IF EXISTS flowboard_item_attachments;
DROP TABLE IF EXISTS flowboard_api_runs;
DROP TABLE IF EXISTS flowboard_api_collections;

ALTER TABLE flowboard_items
  DROP COLUMN IF EXISTS start_date,
  DROP COLUMN IF EXISTS blocked_by_keys,
  DROP COLUMN IF EXISTS estimated_hours,
  DROP COLUMN IF EXISTS logged_hours;
```
