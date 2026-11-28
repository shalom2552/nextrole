import { randomBytes } from "node:crypto";
import { entityTypes } from "../../packages/shared/src/index.ts";
import { withClient } from "./db.mjs";

const chunk = 5000;

const freshId = (id) => {
  const hex = randomBytes(10).toString("hex");
  return `${id.slice(0, 15)}${hex.slice(0, 3)}-${"89ab"[Number.parseInt(hex[3], 16) & 3]}${hex.slice(4, 7)}-${hex.slice(7, 19)}`;
};

async function copiedTables(client) {
  const records = entityTypes.map((type) => type.slug);
  const { rows } = await client.query(
    `SELECT DISTINCT conrelid::regclass::text AS name FROM pg_constraint
     WHERE contype = 'f' AND confrelid::regclass::text = ANY($1) AND NOT conrelid::regclass::text = ANY($1) ORDER BY 1`,
    [records],
  );
  return [...records, ...rows.map((row) => row.name), "mentions"];
}

async function shape(client, table, where = "", params = []) {
  const { rows } = await client.query(`SELECT count(*)::bigint AS rows, coalesce(sum(length((to_jsonb(t) - 'seq')::text)), 0)::bigint AS chars FROM ${table} t ${where}`, params);
  return { rows: Number(rows[0].rows), chars: Number(rows[0].chars) };
}

async function insert(client, table, rows) {
  const { rows: columns } = await client.query(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND is_identity = 'NO' AND is_generated = 'NEVER' ORDER BY ordinal_position",
    [table],
  );
  const list = columns.map((column) => `"${column.column_name}"`).join(", ");
  for (let i = 0; i < rows.length; i += chunk) {
    await client.query(`INSERT INTO ${table} (${list}) SELECT ${list} FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)`, [JSON.stringify(rows.slice(i, i + chunk))]);
  }
}

export async function copyWorld(database, copies) {
  const started = Date.now();
  return withClient(database, async (client) => {
    await client.query("SET nextrole.unjournaled = on");
    await client.query("SET synchronous_commit = off");
    const tables = await copiedTables(client);
    const base = {};
    for (const table of tables) base[table] = (await client.query(`SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY id`)).rows.map((r) => r.row);
    const changeRows = (await client.query("SELECT to_jsonb(r) - 'seq' AS row FROM change_rows r ORDER BY seq")).rows.map((r) => r.row);
    const copiedSet = new Set(tables);
    const touched = new Map();
    for (const row of changeRows) touched.set(row.change_id, (touched.get(row.change_id) ?? true) && copiedSet.has(row.table_name));
    const changes = (await client.query("SELECT to_jsonb(c) AS row FROM changes c ORDER BY created_at, id")).rows.map((r) => r.row).filter((change) => touched.get(change.id));
    const changeIds = changes.map((change) => change.id);
    const ownRows = changeRows.filter((row) => touched.get(row.change_id));

    const before = {};
    for (const table of tables) before[table] = await shape(client, table);
    for (const table of ["changes", "change_rows"]) {
      before[table] = {
        ...(await shape(client, table)),
        copied: await shape(client, table, `WHERE ${table === "changes" ? "id" : "change_id"} = ANY($1::uuid[])`, [changeIds]),
      };
    }

    for (let copy = 1; copy < copies; copy++) {
      const ids = new Map();
      for (const table of tables) for (const row of base[table]) ids.set(row.id, freshId(row.id));
      for (const row of [...changes, ...ownRows]) ids.set(row.id, freshId(row.id));
      const remap = (value) => {
        if (typeof value === "string") return ids.get(value) ?? value;
        if (Array.isArray(value)) return value.map(remap);
        if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, inner]) => [ids.get(key) ?? key, remap(inner)]));
        return value;
      };
      await client.query("BEGIN");
      for (const table of tables) await insert(client, table, base[table].map(remap));
      await insert(client, "changes", changes.map(remap));
      await insert(client, "change_rows", ownRows.map(remap));
      await client.query("COMMIT");
      console.error(`copy ${copy} of ${copies - 1} written, ${Math.round((Date.now() - started) / 1000)} s`);
    }

    const check = {};
    for (const table of tables) {
      const after = await shape(client, table);
      check[table] = { base: before[table], after, same: after.rows === before[table].rows * copies && after.chars === before[table].chars * copies };
    }
    for (const table of ["changes", "change_rows"]) {
      const after = await shape(client, table);
      const { copied, ...all } = before[table];
      check[table] = {
        base: all,
        copiedPerCopy: copied,
        after,
        same: after.rows === all.rows + copied.rows * (copies - 1) && after.chars === all.chars + copied.chars * (copies - 1),
      };
    }
    const broken = Object.entries(check).filter(([, entry]) => !entry.same);
    if (broken.length) throw new Error(`copies changed the shape of ${broken.map(([table]) => table).join(", ")}: ${JSON.stringify(Object.fromEntries(broken))}`);
    return { copies, tables, changesLeftOut: touched.size - changes.length, seconds: Math.round((Date.now() - started) / 1000), shape: check };
  });
}
