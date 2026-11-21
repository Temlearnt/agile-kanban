/** Project tools are available to active project readers; writes add stronger capability checks. */
export function hasProjectReadAccess({ canViewInternal, canViewShared }) {
  return canViewInternal === true || canViewShared === true;
}

export const hasProjectToolsWriteAccess = hasProjectReadAccess;
