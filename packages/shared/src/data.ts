import { megabyteBytes } from "./bytes.js";
import type { EntitySlug } from "./registry.js";

export const dataPath = "/api/data";
export const exportPath = "/api/export";
export const importPath = "/api/import";
export const deleteRecordsPath = "/api/data/delete-records";
export const resetPath = "/api/data/reset";

export const exportApp = "nextrole";
export const exportFormat = 1;
export const importLimitMegabytes = 100;
export const importLimitBytes = importLimitMegabytes * megabyteBytes;

export type ExportRow = Record<string, unknown>;

export interface ExportFile {
  app: typeof exportApp;
  format: typeof exportFormat;
  exportedAt: string;
  records: Record<string, Record<string, string>[]>;
  tables: Record<string, ExportRow[]>;
}

export interface DataSummary {
  counts: { type: EntitySlug; count: number }[];
  databaseBytes: number;
  backup: { at: string | null; location: string | null };
}
