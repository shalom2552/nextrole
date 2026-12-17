export function devApi(base) {
  return async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json)}`);
    return json;
  };
}

export const isApi = (request) => new URL(request.url()).pathname.startsWith("/api/");

export function trackChanges(page, api) {
  const changes = [];
  const undone = new Set();
  const answers = [];
  page.on("response", (response) => {
    if (!isApi(response.request()) || response.request().method() === "GET") return;
    const at = changes.push(null) - 1;
    answers.push(
      response
        .json()
        .then((body) => {
          changes[at] = body?.change?.id ?? null;
          if (body?.undone?.id) undone.add(body.undone.id);
        })
        .catch(() => {}),
    );
  });
  return {
    async post(path, body) {
      const at = changes.push(null) - 1;
      const { data, change } = await api("POST", path, body);
      changes[at] = change?.id ?? null;
      return data;
    },
    settled: () => Promise.all(answers),
    async undo() {
      const failures = [];
      for (const id of changes.filter((id) => id && !undone.has(id)).reverse()) {
        await api("POST", `/api/changes/${id}/undo`, {}).catch((error) => failures.push(`could not undo change ${id}: ${error.message}`));
      }
      return failures;
    },
  };
}
