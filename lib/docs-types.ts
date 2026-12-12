export type DocModeScope = 'both' | 'online';

export type DocGroupId =
  | 'getting-started'
  | 'platforms'
  | 'roles'
  | 'modules'
  | 'integrations';

export type DocPlatformId = 'all' | 'website' | 'cli' | 'desktop';

export type DocRoleId =
  | 'all'
  | 'pm_po'
  | 'developer'
  | 'qa'
  | 'devops'
  | 'security'
  | 'designer_analyst'
  | 'stakeholder';

export interface DocTable {
  headers: string[];
  rows: string[][];
}

export interface DocSection {
  id: string;
  heading: string;
  body: string;
  steps?: string[];
  bullets?: string[];
  table?: DocTable;
  tip?: {
    tone: 'info' | 'warn';
    text: string;
  };
  code?: {
    label: string;
    snippet: string;
  };
}

export interface DocArticle {
  id: string;
  group: DocGroupId;
  title: string;
  modeScope: DocModeScope;
  platforms?: Exclude<DocPlatformId, 'all'>[];
  roles?: Exclude<DocRoleId, 'all'>[];
  readMinutes?: number;
  summary: string;
  tryHref?: string;
  tryLabel?: string;
  sections: DocSection[];
}

export interface DocsTranslation {
  brandTag: string;
  searchPlaceholder: string;
  noSearchResults: string;
  workspaceLink: string;
  boardLink: string;
  onThisPage: string;
  previousLabel: string;
  nextLabel: string;
  copyLabel: string;
  copiedLabel: string;
  scopeBoth: string;
  scopeOnline: string;
  howToTitle: string;
  menuTitle: string;
  platformFilterLabel: string;
  roleFilterLabel: string;
  resetFilterLabel: string;
  allPlatformsLabel: string;
  allRolesLabel: string;
  quickDirectoryTitle: string;
  quickDirectorySubtitle: string;
  readTimeUnit: string;
  platforms: Record<Exclude<DocPlatformId, 'all'>, string>;
  roles: Record<Exclude<DocRoleId, 'all'>, string>;
  groups: Record<DocGroupId, string>;
  articles: DocArticle[];
}
