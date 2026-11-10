import { buildApp } from "./app.js";
import { createDatabase } from "./db/database.js";
import { requireEnv } from "./env.js";

const database = createDatabase({
  host: requireEnv("PGHOST"),
  user: requireEnv("PGUSER"),
  password: requireEnv("PGPASSWORD"),
  database: requireEnv("PGDATABASE"),
});
const app = buildApp({ isDatabaseUp: database.isUp }, { logger: true });
database.onConnectionError((error) => app.log.error({ err: error }, "database connection error"));
app.addHook("onClose", database.close);

await database.migrate();
await app.listen({ host: requireEnv("HOST"), port: Number(requireEnv("PORT")) });
