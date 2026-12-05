import { copy, type Dashboard, type OptionsEdit, type Written } from "@nextrole/shared";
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

interface Saving {
  dashboard: Dashboard;
  removes: boolean;
}

export function useSaveDashboard() {
  const queryClient = useQueryClient();
  const save = useUndoableMutation({
    mutationFn: ({ dashboard }: Saving) => apiRequest<Written<Dashboard>>(dashboardPath, { method: "PUT", body: dashboard }),
    toastLabel: ({ removes }) => (removes ? undefined : null),
    undoable: true,
    cache: putDashboard,
    refetch: [dashboardKey],
    errorToast: copy.dashboard.saveError,
  });
  return (dashboard: Dashboard): Promise<boolean> => {
    const kept = new Set(dashboard.widgets.map((widget) => widget.id));
    const removes = queryClient.getQueryData<Dashboard>(dashboardKey)?.widgets.some((widget) => !kept.has(widget.id)) ?? false;
    return save.mutateAsync({ dashboard, removes }).then(
      () => true,
      () => false,
    );
  };
}
