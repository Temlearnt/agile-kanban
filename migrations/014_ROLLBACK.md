# Rollback Migration 014 (`014_industry_polish.sql`)

Verify database backup before rolling back in production.

```sql
DROP INDEX IF EXISTS idx_flowboard_project_presence_lookup;
DROP TABLE IF EXISTS flowboard_project_presence;
```
