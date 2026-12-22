import { fileURLToPath } from "node:url";
import { buildApp } from "./app.js";
import { externalCalendarSyncerOf } from "./calendar/external-sync.js";
import { createDatabase, databaseConfigFromEnv } from "./db/database.js";
import { requireEnv } from "./env.js";
import { pushDispatcherOf } from "./notifications/push-dispatcher.js";
import { serveWebFiles } from "./web-files.js";

const database = createDatabase(databaseConfigFromEnv());
const app = buildApp(database, { logger: true });
serveWebFiles(app, fileURLToPath(new URL("../../web/dist", import.meta.url)));
database.onConnectionError((error) => app.log.error({ err: error }, "database connection error"));
app.addHook("onClose", database.close);

const { starterFieldsRefused } = await database.migrate();
if (starterFieldsRefused) app.log.error({ err: starterFieldsRefused }, "starter fields not installed; the next start tries again");
await app.listen({ host: requireEnv("HOST"), port: Number(requireEnv("PORT")) });
pushDispatcherOf(app)?.start();
externalCalendarSyncerOf(app)?.start();
