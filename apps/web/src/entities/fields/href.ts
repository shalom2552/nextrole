export function contactHref(kind: "url" | "email" | "phone", value: string): string {
  if (kind === "email") return `mailto:${value}`;
  if (kind === "phone") return `tel:${value.replace(/[^\d+]/g, "")}`;
  return value;
}

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return bareUrl(url);
  }
}

export function bareUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

// Hosts where every address shares the host and only the path tells records apart: the name is the second segment (/in/jane, /company/acme, /owner/repo), or the only one.
const slugHosts = new Set(["linkedin.com", "github.com"]);

export function linkLabel(url: string): string {
  const host = hostname(url);
  if (!slugHosts.has(host)) return host;
  try {
    const segments = new URL(url).pathname.split("/").filter(Boolean);
    const slug = segments[Math.min(1, segments.length - 1)];
    return slug ? decodeURIComponent(slug) : host;
  } catch {
    return host;
  }
}

// A web address shown at rest reads as a link, apart from the plain values beside it.
export const linkText = "underline decoration-faint underline-offset-4";
