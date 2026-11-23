export type WorkflowGateStateInput = {
  state_key?: string;
  label?: string;
  require_qa_pass?: boolean;
  require_design_approved?: boolean;
};

export type MovedCardGateInput = {
  id: string;
  title?: string;
  fromColumnId?: string;
  toColumnId: string;
  targetColumnName?: string;
};

export type WorkflowGateFailure = {
  cardId: string;
  cardTitle: string;
  columnId: string;
  columnLabel: string;
  gate: 'require_qa_pass' | 'require_design_approved';
  reason: string;
};

export function normalizeWorkflowKey(raw: unknown): string;

export function evaluateWorkflowGateFailures(input: {
  workflowStates?: WorkflowGateStateInput[];
  bugsByCardId?: Map<string, Array<{ status?: unknown }>> | Record<string, Array<{ status?: unknown }>>;
  designsByCardId?: Map<string, Array<{ review_status?: unknown }>> | Record<string, Array<{ review_status?: unknown }>>;
  movedCards?: MovedCardGateInput[];
}): { blocked: boolean; failures: WorkflowGateFailure[] };
