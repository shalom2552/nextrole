import { type SelectSetting, settingDefinitions } from "@jobtracker/shared";
import { useEffect } from "react";
import { useSettings } from "./api";

const motion: SelectSetting = settingDefinitions.reduceMotion;
const storageKey = "reduceMotion";
const query = "(prefers-reduced-motion: reduce)";

export function motionReduced(choice: string, systemReduces: boolean) {
  if (choice === "on") return true;
  if (choice === "off") return false;
  return systemReduces;
}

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

// Run before the first render, so the app never animates in while settings load. It sets no listener: MotionSync owns
// that, and a stale one would undo a later choice.
export function applyCachedMotion() {
  setMotion(localStorage.getItem(storageKey) ?? motion.default, window.matchMedia(query).matches);
}

export function MotionSync() {
  const choice = useSettings().data?.reduceMotion;
  useEffect(() => {
    if (!choice) return undefined;
    localStorage.setItem(storageKey, choice);
    return applyMotion(choice);
  }, [choice]);
  return null;
}
