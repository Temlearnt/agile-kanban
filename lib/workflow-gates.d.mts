export type WorkflowGateStateInput = {
  state_key?: string;
  label?: string;
  require_qa_pass?: boolean;
  require_design_approved?: boolean;
  require_blockers_done?: boolean;
  require_checklist_done?: boolean;
};

export type MovedCardGateInput = {
  id: string;
  title?: string;
  fromColumnId?: string;
  toColumnId: string;
  targetColumnName?: string;
  blockedBy?: string[];
  checklist?: Array<{ completed?: boolean }>;
};

export type WorkflowGateFailure = {
  cardId: string;
  cardTitle: string;
  columnId: string;
  columnLabel: string;
  gate: 'require_qa_pass' | 'require_design_approved' | 'require_blockers_done' | 'require_checklist_done';
  reason: string;
};

export function normalizeWorkflowKey(raw: unknown): string;

export function isDoneColumnLike(columnId: unknown, columnName?: unknown): boolean;

export function evaluateWorkflowGateFailures(input: {
  workflowStates?: WorkflowGateStateInput[];
  bugsByCardId?: Map<string, Array<{ status?: unknown }>> | Record<string, Array<{ status?: unknown }>>;
  designsByCardId?: Map<string, Array<{ review_status?: unknown }>> | Record<string, Array<{ review_status?: unknown }>>;
  movedCards?: MovedCardGateInput[];
  allCards?: Array<{ id: string; title?: string; columnId?: string; blockedBy?: string[]; deletedAt?: string; archived?: boolean; checklist?: Array<{ completed?: boolean }> }>;
  columns?: Array<{ id: string; name?: string }>;
  enforceBlockers?: boolean;
}): { blocked: boolean; failures: WorkflowGateFailure[] };
