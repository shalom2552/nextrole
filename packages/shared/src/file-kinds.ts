import { megabyteBytes } from "./bytes.js";
import { copy } from "./copy/index.js";
import { importLimitMegabytes } from "./data.js";

export interface FileKind {
  name: string;
  extensions: readonly string[];
  types: readonly string[];
  maxMegabytes: number;
}

export const fileKindMaxBytes = (kind: FileKind) => kind.maxMegabytes * megabyteBytes;

export const backupFileKind: FileKind = {
  name: copy.common.components.fileDrop.kinds.json,
  extensions: [".json"],
  types: ["application/json"],
  maxMegabytes: importLimitMegabytes,
};
