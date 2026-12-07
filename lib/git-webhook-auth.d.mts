export type GitWebhookProvider = 'github' | 'gitlab' | 'bitbucket';

export function verifyGitWebhookAuth(
  provider: GitWebhookProvider,
  secret: string,
  rawBody: string,
  signature: string | null,
  token: string | null
): boolean;
