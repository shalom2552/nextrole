export function storedValue(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storeValue(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
