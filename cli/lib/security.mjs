const secretPatterns = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9_]{30,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{30,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/,
];
const sensitiveField = /^(?:password|passwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|private[_-]?key)$/i;

export function findBacklogSecrets(value) {
  const findings = [];
  const visit = (entry, currentPath) => {
    if (Array.isArray(entry)) {
      entry.forEach((child, index) => visit(child, `${currentPath}[${index}]`));
      return;
    }
    if (entry && typeof entry === 'object') {
      for (const [key, child] of Object.entries(entry)) visit(child, currentPath ? `${currentPath}.${key}` : key);
      return;
    }
    if (typeof entry !== 'string') return;
    const key = currentPath.split(/[.[\]]/).filter(Boolean).at(-1) || '';
    if ((sensitiveField.test(key) && entry.length >= 8 && !/^\*+$/.test(entry)) || secretPatterns.some((pattern) => pattern.test(entry))) findings.push(currentPath || '(root)');
  };
  visit(value, '');
  return findings;
}
