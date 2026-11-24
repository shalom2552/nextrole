import { type SelectSetting, settingDefinitions } from "@nextrole/shared";
import { useEffect } from "react";
import { storedValue, storeValue } from "@/lib/stored";
import { useSettings } from "./api";

const motion: SelectSetting = settingDefinitions.reduceMotion;
const storageKey = "reduceMotion";
const query = "(prefers-reduced-motion: reduce)";

export function motionReduced(choice: string, systemReduces: boolean) {
  if (choice === "on") return true;
  if (choice === "off") return false;
  return systemReduces;
}

export const motionIsReduced = () => document.documentElement.dataset.motion === "reduce";

function setMotion(choice: string, systemReduces: boolean) {
  const root = document.documentElement;
  if (motionReduced(choice, systemReduces)) root.dataset.motion = "reduce";
  else delete root.dataset.motion;
}

function applyMotion(choice: string) {
  const media = window.matchMedia(query);
  const apply = () => setMotion(choice, media.matches);
  apply();
  if (choice !== "system") return undefined;
  media.addEventListener("change", apply);
  return () => media.removeEventListener("change", apply);
}

export function applyCachedMotion() {
  setMotion(storedValue(storageKey) ?? motion.default, window.matchMedia(query).matches);
}

export function MotionSync() {
  const choice = useSettings().data?.reduceMotion;
  useEffect(() => {
    if (!choice) return undefined;
    storeValue(storageKey, choice);
    return applyMotion(choice);
  }, [choice]);
  return null;
}
