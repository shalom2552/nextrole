export const searchParam = (value: unknown) => (typeof value === "number" || typeof value === "boolean" ? String(value) : value);
