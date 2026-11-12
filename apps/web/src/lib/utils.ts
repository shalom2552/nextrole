import { createCn } from "cn/config";

// The token names from `src/index.css` `@theme` (a test keeps them in step). The class merger must know them, or a
// token class passed into a piece would not replace the piece's own size, weight, leading, spacing, radius or opacity.
export const typeRoles = ["page-title", "section-title", "card-title", "field-label", "body"] as const;
export const spacingTokens = [
  "page",
  "sections",
  "cards",
  "card",
  "fields",
  "label",
  "rows",
  "option-columns",
  "option-row-y",
  "bar",
  "rail",
  "inset",
  "dot",
  "hit",
  "option-name-min",
  "option-name",
  "option-status",
  "icon",
  "inline",
  "rich-text-x",
  "rich-text-y",
  "rich-text",
] as const;
export const radiusTokens = ["inset"] as const;
export const opacityTokens = ["idle"] as const;

// The app's one class merger. The bare `cn` import resolves here too (`resolve.alias` in `vite.config.ts`), so generated
// shadcn pieces merge with it as well (decisions D45).
export const cn = createCn({
  extend: {
    theme: { spacing: [...spacingTokens], radius: [...radiusTokens] },
    // A type role sets size, weight and leading together, so it replaces all three; a later size replaces the role.
    classGroups: { "type-role": [{ text: [...typeRoles] }], opacity: [{ opacity: [...opacityTokens] }] },
    conflictingClassGroups: { "type-role": ["font-size", "font-weight", "leading"], "font-size": ["type-role"] },
  },
});
