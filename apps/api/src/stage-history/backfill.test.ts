import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { migratedBefore } from "../db/test-database.js";

const backfill = fileURLToPath(new URL("../../drizzle/0046_stage_history_backfill.sql", import.meta.url));

test("the backfill gives each Application one entry, its present Stage at its creation, and adds none when run again", async () => {
  await migratedBefore("0046", async (one, client, migrate) => {
    const acme = (await one(`INSERT INTO organizations (name) VALUES ('Acme') RETURNING id`)).id;
    const [first, second] = (await client.query(`SELECT id FROM stages ORDER BY position LIMIT 2`)).rows.map((row) => row.id);
    const add = async (stage: string, createdAt: string) =>
      (await one(`INSERT INTO applications (organization_id, stage_id, created_at) VALUES ($1, $2, $3) RETURNING id`, [acme, stage, createdAt])).id;
    const wishlist = await add(first, "2026-01-05T10:00:00Z");
    const applied = await add(second, "2026-02-07T12:30:00Z");

    await migrate();
    const entries = async () =>
      (await client.query(`SELECT application_id, stage_id, entered_at FROM application_stage_history ORDER BY entered_at`)).rows;
    const expected = [
      { application_id: wishlist, stage_id: first, entered_at: new Date("2026-01-05T10:00:00Z") },
      { application_id: applied, stage_id: second, entered_at: new Date("2026-02-07T12:30:00Z") },
    ];
    expect(await entries()).toEqual(expected);

    await client.query(await readFile(backfill, "utf8"));
    expect(await entries()).toEqual(expected);
  });
});
