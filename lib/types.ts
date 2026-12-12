export type UserRole = 'superadmin' | 'admin' | 'developer' | 'viewer';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
}

export type Priority = 'urgent' | 'high' | 'medium' | 'low' | 'none';
export type WorkType = 'feature' | 'bug' | 'task' | 'spike';

export interface CardLabel {
  id: string;
  name: string;
  color: string;
}

export interface ProjectModule {
  id: string;
  name: string;
  color?: string;
  description?: string;
  pinned?: boolean;
}

export interface ProjectTheme {
  icon: string;
  accentColor: string;
  secondaryColor?: string;
  sidebarTone?: 'light' | 'dark' | 'tinted';
  grain?: boolean;
}

export type CustomFieldType = 'text' | 'number' | 'select' | 'date' | 'url';

export interface CustomFieldDefinition {
  id: string;
  key: string;
  label: string;
  type: CustomFieldType;
  options?: string[];
}

export interface RecurrenceConfig {
  frequency: 'none' | 'daily' | 'weekly' | 'monthly';
  interval?: number;
  lastSpawnedAt?: string;
}

export interface CardTimeEntry {
  id: string;
  startedAt: string;
  endedAt: string;
  minutes: number;
  userName: string;
  note?: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
  assignee?: string;
  dueDate?: string;
  priority?: Priority;
}

export interface CardComment {
  id: string;
  cardId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  createdAt: string;
}

export interface CardHistoryItem {
  id: string;
  cardId: string;
  cardTitle: string;
  action: string;
  fromColumn?: string;
  toColumn?: string;
  userName: string;
  userRole: UserRole;
  timestamp: string;
}

export interface KanbanCard {
  id: string;
  columnId: string;
  title: string;
  description: string;
  epic: string;
  workType?: WorkType;
  priority: Priority;
  labels?: CardLabel[];
  pinned?: boolean;
  archived?: boolean;
  archivedAt?: string;
  deletedAt?: string;
  deletedBy?: string;
  isMilestone?: boolean;
  visibility?: 'internal' | 'shared' | 'confidential';
  assignee: {
    name: string;
    initials: string;
  };
  startDate?: string;
  dueDate?: string;
  blockedBy?: string[];
  estimatedHours?: number;
  loggedHours?: number;
  customFields?: Record<string, string | number>;
  recurrence?: RecurrenceConfig;
  timeEntries?: CardTimeEntry[];
  checklist: ChecklistItem[];
  createdAt: string;
  updatedAt: string;
}

export interface ItemAttachment {
  id: string;
  project_key: string;
  item_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  content_data_url: string;
  uploaded_by: string;
  uploaded_by_email: string;
  created_at: string;
}

export interface CardBugReport {
  id: string;
  itemId: string;
  cardId: string;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  reproductionSteps: string;
  expectedResult: string;
  actualResult: string;
  environment: string;
  appVersion: string;
  imageDataUrl: string | null;
  reporterEmail: string;
  reporterUserId: string | null;
  canVerify: boolean;
  status: 'open' | 'fix_submitted' | 'verified' | 'reopened';
  fixDescription: string | null;
  fixedByEmail: string | null;
  fixedAt: string | null;
  verifiedByEmail: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  messages: CardBugMessage[];
}

export interface CardBugDraft {
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  reproductionSteps: string;
  expectedResult: string;
  actualResult: string;
  environment: string;
  appVersion: string;
}

export interface DesignLink {
  id: string;
  item_id: string;
  cardId?: string;
  url: string;
  provider: string;
  title: string;
  thumbnail_url: string | null;
  frame_image_url?: string | null;
  review_status: 'pending' | 'approved' | 'changes_requested';
  version: number;
  created_at: string;
  updated_at: string;
}

export interface NotificationRow {
  id: number;
  project_key: string | null;
  item_id: string | null;
  kind: string;
  payload: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
  project_name?: string | null;
  item_key?: string | null;
  item_title?: string | null;
}

export interface CardBugMessage {
  id: number;
  userId: string;
  userEmail: string;
  message: string;
  createdAt: string;
}

export interface KanbanColumn {
  id: string;
  name: string;
  wipLimit: number | null; // null means no limit; 1 for 'in_progress' by default
  color: string;
  description: string;
}

export interface ProjectMember {
  user_id: string;
  email: string;
  role: 'developer' | 'viewer';
  created_at: string;
}

export interface BoardSnapshot {
  schemaVersion: number;
  columns: KanbanColumn[];
  cards: KanbanCard[];
  history: CardHistoryItem[];
  comments: CardComment[];
  labels?: CardLabel[];
  modules?: ProjectModule[];
  customFieldDefinitions?: CustomFieldDefinition[];
  theme?: ProjectTheme;
  [key: string]: unknown;
}
