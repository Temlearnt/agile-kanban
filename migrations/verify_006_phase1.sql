-- Read-only verification for migrations/006_phase1_foundation.sql.
-- Run on a disposable Neon branch after applying migrations 001-006.
-- This script intentionally raises an error if imported rows are missing.
DO $$
DECLARE
  project_row record;
  legacy_cards bigint;
  imported_cards bigint;
  legacy_bugs bigint;
  imported_bugs bigint;
  missing_states bigint;
BEGIN
  FOR project_row IN SELECT project_key, data FROM flowboard_projects LOOP
    SELECT count(*) INTO legacy_cards
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(project_row.data->'cards') = 'array' THEN project_row.data->'cards' ELSE '[]'::jsonb END);
    SELECT count(*) INTO imported_cards
    FROM flowboard_items WHERE project_key = project_row.project_key AND legacy_card_id IS NOT NULL;
    IF legacy_cards <> imported_cards THEN
      RAISE EXCEPTION 'Project %: legacy cards %, imported items %', project_row.project_key, legacy_cards, imported_cards;
    END IF;

    SELECT count(*) INTO legacy_bugs FROM flowboard_card_bug_reports WHERE project_key = project_row.project_key;
    SELECT count(*) INTO imported_bugs
    FROM flowboard_item_bugs bug JOIN flowboard_items item ON item.id = bug.item_id
    WHERE item.project_key = project_row.project_key AND item.legacy_card_id IS NOT NULL;
    IF legacy_bugs <> imported_bugs THEN
      RAISE EXCEPTION 'Project %: legacy bug reports %, imported bugs %', project_row.project_key, legacy_bugs, imported_bugs;
    END IF;

    SELECT count(*) INTO missing_states
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(project_row.data->'columns') = 'array' THEN project_row.data->'columns' ELSE '[]'::jsonb END) WITH ORDINALITY AS columns(value, ordinality)
    WHERE NOT EXISTS (
      SELECT 1 FROM flowboard_workflow_states state
      JOIN flowboard_workflows workflow ON workflow.id = state.workflow_id
      WHERE workflow.project_key = project_row.project_key
        AND state.state_key = COALESCE(NULLIF(columns.value->>'id', ''), 'state-' || columns.ordinality::text)
    );
    IF missing_states <> 0 THEN
      RAISE EXCEPTION 'Project %: % legacy columns have no workflow state', project_row.project_key, missing_states;
    END IF;
  END LOOP;
END $$;

-- Summary for manual review. Compare these counts before and after re-running 006.
SELECT 'projects' AS entity, count(*) AS rows FROM flowboard_projects
UNION ALL SELECT 'items', count(*) FROM flowboard_items
UNION ALL SELECT 'bugs', count(*) FROM flowboard_item_bugs
UNION ALL SELECT 'comments', count(*) FROM flowboard_comments
UNION ALL SELECT 'workflow_states', count(*) FROM flowboard_workflow_states
UNION ALL SELECT 'audit_log', count(*) FROM flowboard_audit_log;
