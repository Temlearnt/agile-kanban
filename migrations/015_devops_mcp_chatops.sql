-- FlowBoard Migration 015: DevOps CI/CD Webhooks, Telegram ChatOps & Extended Automations
-- Additive & idempotent.

ALTER TABLE flowboard_notification_channels
  DROP CONSTRAINT IF EXISTS flowboard_notification_channels_channel_type_check;

ALTER TABLE flowboard_notification_channels
  ADD CONSTRAINT flowboard_notification_channels_channel_type_check
  CHECK (channel_type IN ('slack','discord','telegram','webhook','email'));

ALTER TABLE flowboard_automation_rules
  DROP CONSTRAINT IF EXISTS flowboard_automation_rules_trigger_type_check;

ALTER TABLE flowboard_automation_rules
  ADD CONSTRAINT flowboard_automation_rules_trigger_type_check
  CHECK (trigger_type IN (
    'pr_opened',
    'pr_merged',
    'commit_push',
    'bug_critical_created',
    'test_run_failed',
    'deploy_succeeded',
    'deploy_failed',
    'incident_opened'
  ));
