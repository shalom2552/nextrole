export async function waitForApi(base, note) {
  const started = Date.now();
  while (Date.now() - started < 30 * 60_000) {
    try {
      if ((await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(2000) })).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 2000));
  }
  const waited = Date.now() - started;
  if (waited > 5000) note(`waited ${Math.round(waited / 1000)} s for the api to answer again`);
}
