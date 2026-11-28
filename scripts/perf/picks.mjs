import { measuredName, sizeArg, withClient } from "./db.mjs";

const size = sizeArg(process.argv[2]);
const picks = await withClient(measuredName(size), async (client) => {
  const one = async (sql, params = []) => (await client.query(sql, params)).rows[0];
  const bigOrg = (await one("SELECT organization_id AS id FROM applications GROUP BY 1 ORDER BY count(*) DESC, 1 LIMIT 1")).id;
  const busy = await one(
    "SELECT c.id, c.name FROM interactions_contacts_links l JOIN contacts c ON c.id = l.target_id GROUP BY c.id, c.name ORDER BY count(*) DESC, c.id LIMIT 1",
  );
  return {
    bigOrg,
    app: { id: (await one("SELECT id FROM applications WHERE organization_id = $1 ORDER BY id LIMIT 1", [bigOrg])).id },
    contact: { id: (await one("SELECT id FROM contacts ORDER BY lower(name), id LIMIT 1")).id },
    busyContact: busy.id,
    busyContactName: busy.name,
    appIds: (await client.query("SELECT id FROM applications ORDER BY id LIMIT 5")).rows.map((row) => row.id),
  };
});
console.log(JSON.stringify(picks));
