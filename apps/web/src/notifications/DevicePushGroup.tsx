import { copy } from "@nextrole/shared";
import { useEffect, useId, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { showErrorToast, showMessageToast } from "../undo/undo";
import { detectPushSupport, disableDevicePush, enableDevicePush, type PushSupport, readDevicePushStatus } from "./push";

const sectionWords = copy.app.settings.notifications;
const words = sectionWords.push;

type UnavailableSupport = Exclude<PushSupport, "supported">;

const unavailableStatus: Record<UnavailableSupport, { tag: string; description: string }> = {
  insecure: { tag: words.insecureTag, description: words.insecure },
  installRequired: { tag: words.installRequiredTag, description: words.installRequired },
  unsupported: { tag: words.unsupportedTag, description: words.unsupported },
  denied: { tag: words.deniedTag, description: words.denied },
};

export function DevicePushGroup() {
  const switchId = useId();
  const descriptionId = useId();
  const [support, setSupport] = useState<PushSupport>(() => detectPushSupport());
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void readDevicePushStatus().then((status) => {
      if (!active) return;
      setSupport(status.support);
      setSubscribed(status.subscribed);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  async function onCheckedChange(checked: boolean) {
    if (saving) return;
    setSaving(true);
    try {
      if (checked) {
        const result = await enableDevicePush();
        if (result.ok) {
          setSupport("supported");
          setSubscribed(true);
        } else if (result.reason === "denied") {
          setSupport("denied");
          setSubscribed(false);
          showMessageToast(words.allowError);
        } else if (result.reason === "dismissed") {
          setSubscribed(false);
          showMessageToast(words.allowError);
        } else {
          setSubscribed(false);
          showErrorToast(result.error, words.enableError);
        }
      } else {
        try {
          await disableDevicePush();
          setSubscribed(false);
        } catch (error) {
          showErrorToast(error, words.disableError);
        }
      }
    } finally {
      setSaving(false);
    }
  }

  const unavailable = support === "supported" ? null : unavailableStatus[support];

  return (
    <RowGroup title={sectionWords.thisDevice}>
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
          <Switch id={switchId} checked={subscribed} disabled={loading || saving} aria-describedby={descriptionId} onCheckedChange={(next) => void onCheckedChange(next)} />
        )}
      </SettingRow>
    </RowGroup>
  );
}
