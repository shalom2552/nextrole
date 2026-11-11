// Where a stored web address, email or phone number opens. Phone numbers keep only `+` and digits for `tel:`.
export function contactHref(kind: "url" | "email" | "phone", value: string): string {
  if (kind === "email") return `mailto:${value}`;
  if (kind === "phone") return `tel:${value.replace(/[^\d+]/g, "")}`;
  return value;
}

// A web address as shown in lists: no scheme, no `www.`, no trailing slash.
export function shortAddress(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}
