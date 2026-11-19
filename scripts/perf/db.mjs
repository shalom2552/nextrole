// Perf databases live beside the dev one on the same server, named perf_<size> (measured) and perf_<size>_seed (the
// template a seed builds). Nothing here touches any other database.
import { createRequire } from "node:module";

// The api's own driver: the scripts are no workspace, so they declare no dependencies of their own.
const pg = createRequire(new URL("../../apps/api/package.json", import.meta.url))("pg");

export const sizes = ["s", "l"];

export function sizeArg(value) {
  if (!sizes.includes(value)) throw new Error(`size must be one of ${sizes.join(", ")}, got ${value}`);
  return value;
}

export const measuredName = (size) => `perf_${sizeArg(size)}`;
export const seedName = (size) => `perf_${sizeArg(size)}_seed`;

export function config(database) {
  if (!/^perf_[sl](_seed)?$/.test(database) && database !== "postgres") throw new Error(`refusing database ${database}`);
  return { host: process.env.PGHOST, user: process.env.PGUSER, password: process.env.PGPASSWORD, database };
}

export async function withClient(database, work) {
  const client = new pg.Client(config(database));
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

export async function recreate(name, template) {
  await withClient("postgres", async (client) => {
    await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${name}${template ? ` TEMPLATE ${template}` : ""}`);
  });
}

// A fresh copy of the seed. The journal is moved forward so its newest change is a minute old: undo works on it,
// and the 24 hour cleanup does not fire on the first write.
export async function reset(size) {
  await recreate(measuredName(size), seedName(size));
  await withClient(measuredName(size), (client) =>
    client.query(`WITH shift AS (SELECT now() - interval '1 minute' - max(created_at) AS by FROM changes)
      UPDATE changes SET created_at = created_at + shift.by, undone_at = undone_at + shift.by FROM shift`),
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [command, size] = process.argv.slice(2);
  if (command !== "reset") throw new Error("usage: db.mjs reset <s|l>");
  await reset(size);
  console.log(`${measuredName(size)} reset from ${seedName(size)}`);
}
