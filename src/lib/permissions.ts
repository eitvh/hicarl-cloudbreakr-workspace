export function hasFullAccess(role: string) {
  return role === "admin" || role === "owner";
}

// Monitoring reads the source ranges and live worker clock. The default
// manual-jobs GET returns worker ownership for the management panel.
export function canReadManualJobs(role: string, params: URLSearchParams) {
  return hasFullAccess(role) || (role === "member" &&
    (params.has("sourceWindows") || params.has("clockJob")));
}

export function canAccessWorkspace(role: string, method: string, url: Pick<URL, "pathname" | "searchParams">) {
  if (hasFullAccess(role)) return true;
  if (role === "member" && url.pathname === "/api/library") return method === "POST";
  if (role !== "member" || (method !== "GET" && method !== "HEAD")) return false;
  const path = url.pathname;
  if (path === "/" || path === "/monitoring" || path === "/notes") return true;
  if (path === "/api/monitoring/manual-jobs") return canReadManualJobs(role, url.searchParams);
  // Include the existing short aliases for read-only monitoring endpoints.
  return /^\/api\/(?:monitoring\/)?(?:dashboard|api-calls|aws-snapshot|fargate-snapshot|investigate|mysql|staging|runs\/[^/]+)$/.test(path);
}
