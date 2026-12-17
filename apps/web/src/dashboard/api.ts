import { copy, type Dashboard, type OptionsEdit, type Said, sameDashboard, type Written } from "@nextrole/shared";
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
    mutationFn: async ({ edit }: { edit: OptionsEdit; said?: Said | undefined }) => {
      try {
        return await apiRequest<Written<Dashboard>>(dashboardPath, { method: "PATCH", body: { options: edit } });
      } catch (error) {
        if (!isGone(error)) throw error;
        void queryClient.invalidateQueries({ queryKey: dashboardKey });
        throw new ApiError(copy.dashboard.editGone, 404);
      }
    },
    said: ({ said }) => said ?? { kind: "edited" },
    cache: putDashboard,
    refetch: [dashboardKey],
    errorToast: copy.dashboard.optionsError,
  });
  return (options: Readonly<Record<string, unknown>>, said?: Said): Promise<void> =>
    save.mutateAsync({ edit: { id, options }, said }).then(
      () => undefined,
      () => undefined,
    );
}

const { dashboard: place } = copy.terms;
const dashboardNoun = { title: { one: place.title, many: place.title }, sentence: { one: place.sentence, many: place.sentence } };

function onlyMoved(before: Dashboard | undefined, after: Dashboard): boolean {
  if (!before || before.widgets.length !== after.widgets.length || sameDashboard(before, after)) return false;
  const kept = before.widgets.flatMap((widget) => {
    const now = after.widgets.find((each) => each.id === widget.id);
    return now ? [{ ...now, home: widget.home, stack: widget.stack }] : [];
  });
  return kept.length === before.widgets.length && sameDashboard(before, { ...after, widgets: kept });
}

export function useSaveDashboard() {
  const queryClient = useQueryClient();
  const save = useUndoableMutation({
    mutationFn: ({ dashboard }: { dashboard: Dashboard; said?: Said | undefined }) => apiRequest<Written<Dashboard>>(dashboardPath, { method: "PUT", body: dashboard }),
    said: ({ dashboard, said }) =>
      said ?? (onlyMoved(queryClient.getQueryData<Dashboard>(dashboardKey), dashboard) ? { kind: "reordered", thing: copy.terms.widget } : { kind: "changed", thing: dashboardNoun }),
    cache: putDashboard,
    refetch: [dashboardKey],
    errorToast: copy.dashboard.saveError,
  });
  return (dashboard: Dashboard, said?: Said): Promise<boolean> =>
    save.mutateAsync({ dashboard, said }).then(
      () => true,
      () => false,
    );
}
