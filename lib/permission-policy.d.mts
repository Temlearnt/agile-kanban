export function permitsProjectAction(input: {
  permission: string;
  visibility?: string;
  permissions?: string[];
  owner?: boolean;
  externalSuperadmin?: boolean;
}): boolean;
export function permitsStakeholderAction(permission: string, visibility?: string): boolean;
