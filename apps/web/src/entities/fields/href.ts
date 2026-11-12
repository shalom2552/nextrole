// Where a stored web address, email or phone number opens. Phone numbers keep only `+` and digits for `tel:`.
export function contactHref(kind: "url" | "email" | "phone", value: string): string {
  if (kind === "email") return `mailto:${value}`;
  if (kind === "phone") return `tel:${value.replace(/[^\d+]/g, "")}`;
  return value;
}

// A web address as shown: its host without a leading `www.`. A value that does not parse shows bare (`bareUrl`).
export function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return bareUrl(url);
  }
}

// A web address without its scheme, a leading `www.` and a trailing slash.
export function bareUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}
