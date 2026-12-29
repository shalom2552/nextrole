import { copy } from "@nextrole/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import { pushStatusKey } from "../api/keys";
import { Loaded } from "../components/LoadError";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { showErrorToast, showMessageToast } from "../undo/undo";
import { type DevicePushStatus, detectPushSupport, disableDevicePush, enableDevicePush, type PushSupport, readDevicePushStatus } from "./push";

const sectionWords = copy.app.settings.notifications;
const words = sectionWords.push;

type UnavailableSupport = Exclude<PushSupport, "supported">;

const unavailableStatus: Record<UnavailableSupport, { tag: string; description: string }> = {
  insecure: { tag: words.insecureTag, description: words.insecure },
  installRequired: { tag: words.installRequiredTag, description: words.installRequired },
  unsupported: { tag: words.unsupportedTag, description: words.unsupported },
  denied: { tag: words.deniedTag, description: words.denied },
};

const isUnasked = () => detectPushSupport() !== "supported" || Notification.permission !== "granted";

export function DevicePushGroup() {
  const switchId = useId();
  const descriptionId = useId();
  const queryClient = useQueryClient();
  const status = useQuery({
    queryKey: pushStatusKey,
    queryFn: readDevicePushStatus,
    placeholderData: () => (isUnasked() ? { support: detectPushSupport(), subscribed: false } : undefined),
  });
  const change = useMutation({
    mutationFn: async (wanted: boolean) => {
      if (wanted) return enableDevicePush();
      await disableDevicePush();
      return false;
    },
    onSuccess: (subscribed, wanted) => {
      queryClient.setQueryData<DevicePushStatus>(pushStatusKey, { support: detectPushSupport(), subscribed });
      if (wanted && !subscribed) showMessageToast(words.allowError);
    },
    onError: (error, wanted) => showErrorToast(error, wanted ? words.enableError : words.disableError),
  });

  return (
    <RowGroup title={sectionWords.thisDevice}>
      <Loaded query={status} title={words.loadError} loading={<SettingRow label={words.label} description={words.description} layout="inline-fixed" />} inline className="px-card py-setting-row-y">
        {({ support, subscribed }) => {
          const unavailable = support === "supported" ? null : unavailableStatus[support];
          return (
            <SettingRow
              label={words.label}
              htmlFor={unavailable ? undefined : switchId}
              description={unavailable ? unavailable.description : words.description}
              descriptionId={descriptionId}
              layout="inline-fixed"
            >
              {unavailable ? (
                <span className="text-body text-muted-foreground whitespace-nowrap">{unavailable.tag}</span>
              ) : (
                <Switch id={switchId} checked={subscribed} disabled={change.isPending} aria-describedby={descriptionId} onCheckedChange={(next) => change.mutate(next)} />
              )}
            </SettingRow>
          );
        }}
      </Loaded>
    </RowGroup>
  );
}
