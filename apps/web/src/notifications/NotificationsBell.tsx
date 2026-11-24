import { copy } from "@nextrole/shared";
import { BellIcon } from "lucide-react";
import { useState } from "react";
import { Cue, IconButton } from "../components/IconButton";
import { PickerSurface } from "../components/picker/PickerSurface";
import { useNotifications } from "./api";
import { NotificationsPanel } from "./NotificationsPanel";

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const query = useNotifications();
  const unread = query.data?.unread ?? 0;
  const trigger = (
    <IconButton
      label={copy.app.notifications.named(unread)}
      tooltip={copy.app.notifications.title}
      icon={BellIcon}
      variant="outline"
      size="icon"
      className="relative"
      badge={unread > 0 && <Cue slot="notifications-cue" />}
    />
  );
  return (
    <PickerSurface open={open} onOpenChange={setOpen} title={copy.app.notifications.title} slot="notifications" align="end" className="w-inbox [--spacing-menu-cap:var(--spacing-inbox-height)]" trigger={trigger}>
      {(inSheet) => <NotificationsPanel query={query} touch={inSheet} close={() => setOpen(false)} />}
    </PickerSurface>
  );
}
