import { copy } from "@nextrole/shared";
import { BellIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Cue, IconButton } from "../components/IconButton";
import { PickerSurface } from "../components/picker/PickerSurface";
import { useNotifications } from "./api";
import { NotificationsPanel } from "./NotificationsPanel";

const words = copy.app.notifications;

function useRiseSaid(unread: number | undefined) {
  const [said, setSaid] = useState("");
  const last = useRef(unread);
  useEffect(() => {
    const before = last.current;
    last.current = unread;
    if (unread === undefined || before === undefined || unread === before) return;
    setSaid(unread > before ? words.named(unread) : "");
  }, [unread]);
  return said;
}

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const query = useNotifications();
  const unread = query.data?.unread ?? 0;
  const said = useRiseSaid(query.data?.unread);
  const trigger = (
    <IconButton label={words.named(unread)} icon={BellIcon} variant="outline" size="icon" className="relative" badge={unread > 0 && <Cue slot="notifications-cue" />} />
  );
  return (
    <>
      <PickerSurface
        open={open}
        onOpenChange={setOpen}
        title={words.title}
        slot="notifications"
        align="end"
        className="w-inbox min-h-[min(max(var(--inbox-held,0px),var(--spacing-inbox-min)),var(--menu-room,var(--radix-popover-content-available-height)),var(--spacing-inbox-height))] [--spacing-menu-cap:var(--spacing-inbox-height)]"
        trigger={trigger}
      >
        {(inSheet) => <NotificationsPanel query={query} touch={inSheet} close={() => setOpen(false)} />}
      </PickerSurface>
      <span aria-live="polite" data-slot="notifications-said" className="sr-only">
        {said}
      </span>
    </>
  );
}
