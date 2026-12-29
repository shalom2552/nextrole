import { isUuid } from "../ids.js";
import { isRecord } from "../parse.js";
import { linkableTypeOf, type RecordRef } from "../registry.js";

export const isRecordLink = (value: unknown): value is RecordRef => isRecord(value) && linkableTypeOf(value.type) !== undefined && isUuid(value.id);

export const readRecordLinks = (value: unknown): RecordRef[] => (Array.isArray(value) ? value.filter(isRecordLink).map(({ type, id }) => ({ type, id })) : []);
