import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { isObjectStorageConfigured } from '../../../lib/object-storage';

const CHECKS = [
  { migration: '001_flowboard.sql', table: 'flowboard_projects' },
  { migration: '003_account_roles.sql', table: 'flowboard_accounts' },
  { migration: '006_phase1_foundation.sql', table: 'flowboard_items' },
  { migration: '007_phase1_completion.sql', table: 'flowboard_project_settings' },
  { migration: '008_phase2_work_management.sql', table: 'flowboard_sprints' },
  { migration: '009_phase3_specialization.sql', table: 'flowboard_workflows' },
  { migration: '010_qa_grid.sql', table: 'flowboard_test_case_counters' },
  { migration: '011_enterprise_features.sql', table: 'flowboard_api_collections' },
  { migration: '012_production_upgrade.sql', table: 'flowboard_api_environments' },
  { migration: '013_ux_workflow_upgrade.sql', table: 'flowboard_automation_logs' },
  { migration: '014_industry_polish.sql', table: 'flowboard_project_presence' },
];

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if ('response' in auth) return auth.response;
  if (!sql) return databaseUnavailable();

  const tableNames = CHECKS.map((c) => c.table);
  const existing = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = ANY(${tableNames})
  `;
  const present = new Set(existing.map((r) => String(r.table_name)));

  const migrations = CHECKS.map((c) => ({
    migration: c.migration,
    ready: present.has(c.table),
  }));

  return json({
    databaseReady: true,
    migrations,
    allMigrationsReady: migrations.every((m) => m.ready),
    integrations: {
      emailResend: Boolean(process.env.RESEND_API_KEY && process.env.FLOWBOARD_EMAIL_FROM),
      objectStorageS3: isObjectStorageConfigured(),
      githubWebhook: Boolean(process.env.GITHUB_WEBHOOK_SECRET),
      gitlabWebhook: Boolean(process.env.GITLAB_WEBHOOK_TOKEN),
      bitbucketWebhook: Boolean(process.env.BITBUCKET_WEBHOOK_SECRET),
    },
  });
}
