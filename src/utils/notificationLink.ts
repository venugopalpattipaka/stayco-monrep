/** Notification navigation is restricted to the existing private booking route. */
export function notificationLink(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value, "https://notification.invalid");
    if (url.protocol === "https:" && /^\/booking\/[A-Za-z0-9_-]+$/.test(url.pathname))
      return url.pathname;
  } catch {
    /* Old notifications have no link. */
  }
}
