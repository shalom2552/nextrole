/// <reference types="node" />
import { readFileSync } from "node:fs";
import { newColorHex, settingDefinitions, starterOptions, type Swatch } from "@nextrole/shared";
import { describe, expect, test } from "vitest";

const stylesheet = readFileSync(`${import.meta.dirname}/../index.css`, "utf8");

type Rgb = readonly [number, number, number];
type Color = { rgb: Rgb; alpha: number };

function tokenBlock(selector: string): Map<string, string> {
  for (let start = stylesheet.indexOf(`\n${selector} {`); start !== -1; start = stylesheet.indexOf(`\n${selector} {`, start + 1)) {
    const body = stylesheet.slice(start, stylesheet.indexOf("\n}\n", start));
    if (!/^\s*--background:/m.test(body)) continue;
    return new Map([...body.matchAll(/^\s*--([\w-]+):\s*(.+?);$/gm)].map((match) => [match[1] ?? "", match[2] ?? ""]));
  }
  throw new Error(`no token block for ${selector}`);
}

const themes = { light: tokenBlock(":root"), dark: tokenBlock(".dark") };
type ThemeName = keyof typeof themes;

const linear = (channel: number) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
const gamma = (channel: number) => {
  const clipped = Math.min(1, Math.max(0, channel));
  return clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
};

function fromOklch(l: number, c: number, h: number): Rgb {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    gamma(4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short),
    gamma(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short),
    gamma(-0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short),
  ];
}

function toOklch(rgb: Rgb): [number, number, number] {
  const [r, g, b] = rgb.map(linear) as [number, number, number];
  const long = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const medium = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const short = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const l = 0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short;
  const a = 1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short;
  const bb = 0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short;
  return [l, Math.hypot(a, bb), ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360];
}

function parseColor(value: string, what: string): Color {
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex;
    return { rgb: [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16) / 255) as unknown as Rgb, alpha: 1 };
  }
  const rgba = value.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/);
  if (rgba) return { rgb: [rgba[1], rgba[2], rgba[3]].map((channel) => Number(channel) / 255) as unknown as Rgb, alpha: Number(rgba[4]) };
  const oklch = value.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/);
  if (oklch) return { rgb: fromOklch(Number(oklch[1]), Number(oklch[2]), Number(oklch[3])), alpha: 1 };
  throw new Error(`${what} is ${value}, not a hex, rgba or plain oklch color`);
}

function raw(theme: ThemeName, token: string): string {
  const value = themes[theme].get(token) ?? themes.light.get(token);
  if (value === undefined) throw new Error(`--${token} is missing from the ${theme} block`);
  const reference = value.match(/^var\(--([\w-]+)\)$/)?.[1];
  return reference ? raw(theme, reference) : value;
}

const color = (theme: ThemeName, token: string) => parseColor(raw(theme, token), `--${token} in ${theme}`);
const number = (theme: ThemeName, token: string) => Number(raw(theme, token));

function over(top: Color, ground: Rgb): Rgb {
  return top.rgb.map((channel, i) => channel * top.alpha + (ground[i] ?? 0) * (1 - top.alpha)) as unknown as Rgb;
}

function solid(theme: ThemeName, token: string): Rgb {
  const found = color(theme, token);
  if (found.alpha !== 1) throw new Error(`--${token} in ${theme} is see-through, not a surface`);
  return found.rgb;
}

const luminance = ([r, g, b]: Rgb) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

function mixInOklch(a: Rgb, b: Rgb, share: number): Rgb {
  const [la, ca, ha] = toOklch(a);
  const [lb, cb, hb] = toOklch(b);
  const turn = ((hb - ha + 540) % 360) - 180;
  return fromOklch(la * share + lb * (1 - share), ca * share + cb * (1 - share), ha + turn * (1 - share));
}

function mixInOklab(a: Rgb, b: Rgb, share: number): Rgb {
  const lab = (rgb: Rgb) => {
    const [l, c, h] = toOklch(rgb);
    return [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)] as const;
  };
  const [la, aa, ba] = lab(a);
  const [lb, ab, bb] = lab(b);
  const [l, x, y] = [la * share + lb * (1 - share), aa * share + ab * (1 - share), ba * share + bb * (1 - share)];
  return fromOklch(l, Math.hypot(x, y), ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);
}

const percent = (theme: ThemeName, token: string) => Number(raw(theme, token).replace("%", "")) / 100;

const surfaces = ["background", "card", "popover", "secondary", "surface-2", "sidebar"];
const texts = [
  "foreground",
  "card-foreground",
  "popover-foreground",
  "secondary-foreground",
  "accent-foreground",
  "sidebar-foreground",
  "sidebar-accent-foreground",
  "muted-foreground",
  "faint",
  "destructive",
];

const formula = (selector: string, token: string) => {
  const found = stylesheet.match(new RegExp(`\\n${selector.replace(".", "\\.")} \\{[^}]*--${token}: ([^;]+);`))?.[1];
  if (!found) throw new Error(`no --${token} rule for ${selector}`);
  return found;
};
const buttonText = formula(":root", "primary-foreground").match(/calc\(([\d.]+) \+ ([\d.]+) \* clamp\(0, \(([\d.]+) - l\)/);
const [darkText, lightStep, lightBelow] = [buttonText?.[1], buttonText?.[2], buttonText?.[3]].map(Number) as [number, number, number];
const inkLimit = {
  light: (l: number) => Math.min(l, Number(formula(":root", "primary-ink").match(/min\(l, ([\d.]+)\)/)?.[1])),
  dark: (l: number) => Math.max(l, Number(formula(".dark", "primary-ink").match(/max\(l, ([\d.]+)\)/)?.[1])),
};

const ringOf = {
  light: (ink: number) => {
    const [step, floor] = (
      formula(":root", "ring")
        .match(/max\(calc\(l \+ \(1 - l\) \* ([\d.]+)\), ([\d.]+)\)/)
        ?.slice(1) ?? []
    ).map(Number) as [number, number];
    return Math.max(ink + (1 - ink) * step, floor);
  },
  dark: (ink: number) => ink * Number(formula(".dark", "ring").match(/calc\(l \* ([\d.]+)\)/)?.[1]),
};

const accentLch = (theme: ThemeName, swatch: Swatch) =>
  ((swatch.color[theme] ?? swatch.color.dark).match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/)?.slice(1) ?? []).map(Number) as [number, number, number];

test("with the Neutral accent in light, the focus ring is a soft gray, not a black frame", () => {
  const neutral = settingDefinitions.accentColor.swatches.find((swatch) => swatch.value === settingDefinitions.accentColor.default);
  if (!neutral) throw new Error("no default accent");
  expect(ringOf.light(inkLimit.light(accentLch("light", neutral)[0]))).toBeGreaterThan(0.5);
});

const palette = [...starterOptions.palette.map((option) => option.hex), newColorHex, "#fde047", "#1f2937"];

describe.each(Object.keys(themes) as ThemeName[])("%s theme", (theme) => {
  test("every text color holds 4.5:1 on every solid surface", () => {
    for (const surface of surfaces) {
      for (const text of texts) expect(contrast(over(color(theme, text), solid(theme, surface)), solid(theme, surface)), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("faint text stays dimmer than muted text", () => {
    const card = solid(theme, "card");
    expect(contrast(solid(theme, "faint"), card)).toBeLessThan(contrast(solid(theme, "muted-foreground"), card));
  });

  test("a control's edge holds 3:1 on the card and the page", () => {
    for (const ground of ["card", "background"]) expect(contrast(over(color(theme, "control-edge"), solid(theme, ground)), solid(theme, ground)), ground).toBeGreaterThanOrEqual(3);
  });

  test("destructive text reads on its tint, and white reads on its fill", () => {
    const card = solid(theme, "card");
    expect(contrast(solid(theme, "destructive"), over(color(theme, "destructive-tint"), card))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(solid(theme, "on-destructive"), solid(theme, "destructive-fill"))).toBeGreaterThanOrEqual(4.5);
  });

  test("success and warning icons hold 3:1 on a toast", () => {
    for (const icon of ["success", "warning"]) expect(contrast(solid(theme, icon), solid(theme, "popover")), icon).toBeGreaterThanOrEqual(3);
  });

  test("a segmented control's labels read on its track and on the chosen thumb", () => {
    const card = solid(theme, "card");
    expect(contrast(solid(theme, "foreground"), solid(theme, "segment-thumb"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(solid(theme, "muted-foreground"), over(color(theme, "segment-track"), card))).toBeGreaterThanOrEqual(4.5);
  });

  test("a field's text and placeholder read on its fill", () => {
    const fill = over(color(theme, "field-fill"), solid(theme, "card"));
    for (const text of ["foreground", "faint"]) expect(contrast(solid(theme, text), fill), text).toBeGreaterThanOrEqual(4.5);
  });

  test("every accent color carries its button text and its ink at 4.5:1", () => {
    expect(lightBelow).toBeGreaterThan(0);
    for (const swatch of settingDefinitions.accentColor.swatches) {
      const value = swatch.color[theme] ?? swatch.color.dark;
      const [l, c, h] = (value.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/)?.slice(1) ?? []).map(Number) as [number, number, number];
      const fill = fromOklch(l, c, h);
      const text = fromOklch(darkText + (l < lightBelow ? lightStep : 0), 0, 0);
      if (theme === "light") expect(l, `${swatch.value} carries white text`).toBeLessThan(lightBelow);
      expect(contrast(text, fill), `${swatch.value} button`).toBeGreaterThanOrEqual(4.5);
      const ink = fromOklch(inkLimit[theme](l), c, h);
      for (const surface of ["background", "card", "sidebar"]) expect(contrast(ink, solid(theme, surface)), `${swatch.value} ink on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("every accent's focus ring holds 3:1 on the card, the page and the sidebar", () => {
    for (const swatch of settingDefinitions.accentColor.swatches) {
      const [l, c, h] = accentLch(theme, swatch);
      const ring = fromOklch(ringOf[theme](inkLimit[theme](l)), c, h);
      for (const surface of ["card", "background", "sidebar"]) expect(contrast(ring, solid(theme, surface)), `${swatch.value} ring on ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });

  test("text on a card tinted by a Color holds 4.5:1, pale and dark colors too", () => {
    for (const hex of palette) {
      const [l, c, h] = toOklch(mixInOklab(parseColor(hex, hex).rgb, solid(theme, "card"), percent(theme, "card-tint")));
      const fill = fromOklch(Math.min(Math.max(l, number(theme, "card-tint-light-min")), number(theme, "card-tint-light-max")), c, h);
      for (const text of ["foreground", "muted-foreground", "faint"]) expect(contrast(over(color(theme, text), fill), fill), `${text} on ${hex}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("a colored option's pill text reads on its tint, pale and dark colors too", () => {
    const card = solid(theme, "card");
    for (const hex of palette) {
      const option = parseColor(hex, hex).rgb;
      const [l, c, h] = toOklch(mixInOklch(option, solid(theme, "foreground"), 0.55));
      const ink = fromOklch(Math.min(Math.max(l, number(theme, "option-ink-min")), number(theme, "option-ink-max")), c, h);
      expect(contrast(ink, over({ rgb: option, alpha: 0.18 }, card)), hex).toBeGreaterThanOrEqual(4.5);
    }
  });
});
