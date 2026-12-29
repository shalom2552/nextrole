import { safeHttpUrl } from "@nextrole/shared";

const maxNotesLength = 4_000;
const tags =
  /<!--[\s\S]*?-->|<\/?(?:a|abbr|b|big|blockquote|body|br|center|code|div|em|font|h[1-6]|head|hr|html|html-blob|i|img|li|meta|o:p|ol|p|pre|s|small|span|strike|strong|style|sub|sup|table|tbody|td|tfoot|th|thead|title|tr|u|ul|wbr)(?:\s[^<>]*)?\/?>/gi;
const named: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decoded(text: string): string {
  return text.replace(/&(?:(nbsp|amp|lt|gt|quot|apos)|#(\d+)|#x([\da-f]+));/gi, (whole, name?: string, decimal?: string, hex?: string) => {
    if (name) return named[name.toLowerCase()] ?? whole;
    const code = decimal ? Number.parseInt(decimal, 10) : Number.parseInt(hex ?? "", 16);
    return code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}

export function eventNotes(raw: string | null | undefined): string | null {
  const plain = (raw ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, inner: string) => {
      const label = inner.replace(tags, "").trim();
      const safe = safeHttpUrl(decoded(href));
      if (!safe) return label;
      return label.length === 0 || label === safe || label === href ? safe : `${label} (${safe})`;
    })
    .replace(
      /([\w.,:;!?]?)([ \t]*)<(https?:\/\/[^\s<>]+)>(?=(\w?))/gi,
      (_, before: string, gap: string, url: string, after: string) => `${before}${before && !gap ? " " : gap}${url}${after ? " " : ""}`,
    )
    .replace(/<mailto:[^\s<>]+>/gi, "")
    .replace(/<br\s*\/?>|<\/(?:p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(tags, "");
  const tidy = decoded(plain)
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return tidy.length > 0 ? tidy.slice(0, maxNotesLength) : null;
}
