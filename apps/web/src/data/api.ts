import { copy, type DataSummary, dataPath, deleteRecordsPath, exportFileName, exportPath, importPath, resetPath, type Written } from "@nextrole/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFile, apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { showErrorToast, startOver } from "../undo/undo";

const words = copy.app.settings.data;

const summaryKey = [...entitiesKey, "data-summary"];

const urlLifetimeMs = 60_000;

export function useDataSummary() {
  return useQuery({ queryKey: summaryKey, queryFn: () => apiRequest<DataSummary>(dataPath) });
}

async function downloadExport() {
  const { file, name } = await apiFile(exportPath);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name ?? exportFileName(new Date().toISOString().slice(0, 10));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), urlLifetimeMs);
}

export function useDownloadExport() {
  return useMutation({ mutationFn: downloadExport, onError: (error) => showErrorToast(error, words.export.failed) });
}

export type DataWipe = { kind: "import"; file: File } | { kind: "deleteRecords" } | { kind: "reset" };

const wipePaths = { import: importPath, deleteRecords: deleteRecordsPath, reset: resetPath };

export function useDataWipe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (wipe: DataWipe) => apiRequest<Written<null>>(wipePaths[wipe.kind], { method: "POST", body: wipe.kind === "import" ? wipe.file : {} }),
    onSuccess: (_answer, wipe) => startOver(queryClient, words[wipe.kind].done),
    onError: (error, wipe) => showErrorToast(error, words[wipe.kind].failed),
  });
}
