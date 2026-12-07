import { copy, type Dashboard, type OptionsEdit, type Written } from "@nextrole/shared";
import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "../api/client";
import { isGone } from "../api/query-client";
import { useUndoableMutation } from "../undo/undo";

const dashboardKey = ["dashboard"];
export const dashboardPath = "/api/dashboard";

const putDashboard = (queryClient: QueryClient, dashboard: Dashboard) => queryClient.setQueryData(dashboardKey, dashboard);

export const placedOn = (queryClient: QueryClient, id: string): boolean => queryClient.getQueryData<Dashboard>(dashboardKey)?.widgets.some((widget) => widget.id === id) ?? false;

export function useDashboard(select: (dashboard: Dashboard) => Dashboard) {
  return useQuery({ queryKey: dashboardKey, queryFn: () => apiRequest<Dashboard>(dashboardPath), select });
}

export function useOptionsSave(id: string) {
  const queryClient = useQueryClient();
  const save = useUndoableMutation({
    mutationFn: async (edit: OptionsEdit) => {
      try {
        return await apiRequest<Written<Dashboard>>(dashboardPath, { method: "PATCH", body: { options: edit } });
      } catch (error) {
        if (!isGone(error)) throw error;
        void queryClient.invalidateQueries({ queryKey: dashboardKey });
        throw new ApiError(copy.dashboard.editGone, 404);
      }
    },
    toastLabel: () => null,
    cache: putDashboard,
    refetch: [dashboardKey],
    errorToast: copy.dashboard.optionsError,
  });
  return (options: Readonly<Record<string, unknown>>): Promise<void> =>
    save.mutateAsync({ id, options }).then(
      () => undefined,
      () => undefined,
    );
}

export function useSaveDashboard() {
  const save = useUndoableMutation({
    mutationFn: (dashboard: Dashboard) => apiRequest<Written<Dashboard>>(dashboardPath, { method: "PUT", body: dashboard }),
    undoable: true,
    cache: putDashboard,
    refetch: [dashboardKey],
    errorToast: copy.dashboard.saveError,
  });
  return (dashboard: Dashboard): Promise<boolean> =>
    save.mutateAsync(dashboard).then(
      () => true,
      () => false,
    );
}
