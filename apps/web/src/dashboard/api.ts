import { copy, type Dashboard, type DashboardEdit, type Written } from "@nextrole/shared";
import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "../api/client";
import { isGone } from "../api/query-client";
import { useUndoableMutation } from "../undo/undo";

const dashboardKey = ["dashboard"];
export const dashboardPath = "/api/dashboard";

const putDashboard = (queryClient: QueryClient, dashboard: Dashboard) => queryClient.setQueryData(dashboardKey, dashboard);

export const placedOn = (queryClient: QueryClient, id: string): boolean => queryClient.getQueryData<Dashboard>(dashboardKey)?.widgets.some((widget) => widget.id === id) ?? false;

export function useDashboard() {
  return useQuery({ queryKey: dashboardKey, queryFn: () => apiRequest<Dashboard>(dashboardPath) });
}

function useEdit(errorToast: string | undefined) {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: async (edit: DashboardEdit) => {
      try {
        return await apiRequest<Written<Dashboard>>(dashboardPath, { method: "PATCH", body: edit });
      } catch (error) {
        if (!isGone(error)) throw error;
        void queryClient.invalidateQueries({ queryKey: dashboardKey });
        throw new ApiError(copy.dashboard.editGone, 404);
      }
    },
    toastLabel: (edit) => ("remove" in edit ? undefined : null),
    undoable: (edit) => "remove" in edit,
    cache: putDashboard,
    refetch: [dashboardKey],
    errorToast,
  });
}

export const useDashboardEdit = () => useEdit(copy.dashboard.editError);

export function useOptionsSave(id: string, errorToast?: string) {
  const edit = useEdit(errorToast);
  return (options: Readonly<Record<string, unknown>>): Promise<void> =>
    edit.mutateAsync({ options: { id, options } }).then(
      () => undefined,
      (error: unknown) => {
        if (errorToast === undefined) throw error;
      },
    );
}

export function useResetDashboard() {
  return useUndoableMutation({
    mutationFn: () => apiRequest<Written<Dashboard>>(dashboardPath, { method: "DELETE", body: {} }),
    undoable: true,
    cache: putDashboard,
    refetch: [dashboardKey],
    errorToast: copy.dashboard.resetError,
  });
}
