import { copy, type DataSummary, dataPath, deleteRecordsPath, exportPath, importPath, resetPath, type Written } from "@nextrole/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFile, apiRequest, isRefusal } from "../api/client";
import { entitiesKey } from "../api/keys";
import { refetchEverything, showErrorToast, showToast } from "../undo/undo";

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
  link.download = name;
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
    mutationFn: (wipe: DataWipe) =>
      apiRequest<Written<null>>(wipePaths[wipe.kind], { method: "POST", body: wipe.kind === "import" ? wipe.file : {}, timeout: false }),
    onSuccess: (_answer, wipe) => {
      showToast(words[wipe.kind].done);
      return refetchEverything(queryClient);
    },
    onError: (error, wipe) => {
      showErrorToast(error, words[wipe.kind].failed);
      return isRefusal(error) ? undefined : refetchEverything(queryClient);
    },
  });
}
