# Rollback Guide: `013_ux_workflow_upgrade.sql`

If you need to revert the schema additions introduced in migration `013_ux_workflow_upgrade.sql`:

```sql
DROP INDEX IF EXISTS idx_flowboard_automation_logs_project_time;
DROP TABLE IF EXISTS flowboard_automation_logs;

ALTER TABLE flowboard_workflow_states
  DROP COLUMN IF EXISTS require_design_approved,
  DROP COLUMN IF EXISTS require_qa_pass;

ALTER TABLE flowboard_design_annotations
  DROP COLUMN IF EXISTS category;

ALTER TABLE flowboard_design_links
  DROP COLUMN IF EXISTS frame_image_url;
```

All API routes include `missingSchema` fallbacks so the application remains operational even before migration `013` is applied.
