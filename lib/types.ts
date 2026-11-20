export type UserRole = 'superadmin' | 'admin' | 'developer' | 'viewer';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
}

export type Priority = 'low' | 'medium' | 'high';

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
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
  priority: Priority;
  assignee: {
    name: string;
    initials: string;
  };
  dueDate?: string;
  checklist: ChecklistItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CardBugReport {
  cardId: string;
  description: string;
  imageDataUrl: string | null;
  reporterEmail: string;
  reporterUserId: string | null;
  canVerify: boolean;
  status: 'open' | 'fix_submitted' | 'verified' | 'reopened';
  fixDescription: string | null;
  fixedByEmail: string | null;
  fixedAt: string | null;
  updatedAt: string;
  messages: CardBugMessage[];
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
  [key: string]: unknown;
}
