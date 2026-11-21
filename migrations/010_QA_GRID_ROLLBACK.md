# Rollback for migration 010

Migration 010 is additive. Do not drop the added columns or counters as a routine rollback: that would delete case identifiers and QA metadata entered after deployment.

To disable the Q1 interface, revert the application deployment while leaving the migration in place. Existing test plans, cases, runs, and results continue to work with the older application because the migration does not remove or rename their columns.

If a full schema rollback is explicitly required, first export `flowboard_items` rows where `type = 'test_case'`, `flowboard_test_runs`, and `flowboard_test_results`, including the new QA columns. Then, during a maintenance window, drop `flowboard_test_case_links`, both counter tables, the two indexes, and only the columns introduced by migration 010. Restore the exported metadata before redeploying the new application. The permission arrays can be restored from the pre-migration backup; do not remove legacy `test.manage`.

No production database was contacted or changed by this work.
