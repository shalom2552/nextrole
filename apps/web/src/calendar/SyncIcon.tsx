import { LoaderCircleIcon, RefreshCwIcon } from "lucide-react";
import { IconSwap } from "../components/IconSwap";

export function SyncIcon({ syncing }: { syncing: boolean }) {
  return <IconSwap state={syncing} icon={syncing ? <LoaderCircleIcon className="animate-spin" /> : RefreshCwIcon} />;
}
