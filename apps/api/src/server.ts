import { buildApp } from "./app.js";
import { createDatabase, databaseConfigFromEnv } from "./db/database.js";
import { requireEnv } from "./env.js";

const database = createDatabase(databaseConfigFromEnv());
const app = buildApp(database, { logger: true });
database.onConnectionError((error) => app.log.error({ err: error }, "database connection error"));
app.addHook("onClose", database.close);

const { starterFieldsRefused } = await database.migrate();
if (starterFieldsRefused) app.log.error({ err: starterFieldsRefused }, "starter fields not installed; the next start tries again");
await app.listen({ host: requireEnv("HOST"), port: Number(requireEnv("PORT")) });
