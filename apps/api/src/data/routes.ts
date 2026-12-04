import {
  copy,
  dataPath,
  deleteRecordsPath,
  exportApp,
  exportPath,
  importLimitBytes,
  importPath,
  resetPath,
  type Written,
} from "@nextrole/shared";
import type { FastifyError, FastifyInstance } from "fastify";
import { Refusal } from "../errors.js";
import type { DataStore } from "./store.js";

const exportFileName = (day: string) => `${exportApp}-export-${day}.json`;

const nothingToUndo: Written<null> = { data: null, change: null };

const unreadableBodies = new Set(["FST_ERR_CTP_INVALID_JSON_BODY", "FST_ERR_CTP_EMPTY_JSON_BODY", "FST_ERR_CTP_INVALID_MEDIA_TYPE"]);

function importError(error: FastifyError): Error {
  if (error.statusCode === 413) return new Refusal(400, copy.server.data.tooLargeError);
  if (unreadableBodies.has(error.code) || error instanceof SyntaxError) return new Refusal(400, copy.server.data.notJsonError);
  return error;
}

export function dataRoutes(store: DataStore) {
  return async (app: FastifyInstance) => {
    app.get(dataPath, () => store.summary());

    app.get(exportPath, async (_request, reply) => {
      const file = await store.exportFile();
      reply.header("content-disposition", `attachment; filename="${exportFileName(file.exportedAt.slice(0, 10))}"`);
      return file;
    });

    app.post(
      importPath,
      {
        bodyLimit: importLimitBytes,
        errorHandler: (error) => {
          throw importError(error);
        },
      },
      async (request): Promise<Written<null>> => {
        await store.importFile(request.body);
        return nothingToUndo;
      },
    );

    app.post(resetPath, async (): Promise<Written<null>> => {
      await store.reset();
      return nothingToUndo;
    });

    app.post(deleteRecordsPath, async (): Promise<Written<null>> => {
      await store.deleteRecords();
      return nothingToUndo;
    });
  };
}
