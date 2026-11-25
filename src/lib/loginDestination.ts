export function loginDestination(
  requested: string | null,
  staff: boolean,
  host: boolean,
  supervisor: boolean = false,
) {
  let safe = "";
  if (
    requested?.startsWith("/") &&
    !requested.startsWith("//") &&
    !/[\\\u0000-\u001f]/.test(requested)
  ) {
    // Parser-only origin: never a deployment target or navigation destination.
    const origin = "https://redirect.invalid";
    const url = new URL(requested, origin);
    if (url.origin === origin) safe = `${url.pathname}${url.search}${url.hash}`;
  }
  if (staff)
    return safe === "/admin" || safe.startsWith("/admin/") || safe.startsWith("/admin?")
      ? safe
      : "/admin";
  if (host || supervisor)
    return safe.startsWith("/host/") ||
      safe.startsWith("/host?") ||
      safe.startsWith("/account/") ||
      safe.startsWith("/supervisor/")
      ? safe
      : "/host/dashboard";
  return safe || "/search";
}
