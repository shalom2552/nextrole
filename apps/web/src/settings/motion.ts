import { type SelectSetting, settingDefinitions } from "@nextrole/shared";
import { useEffect } from "react";
import { storedValue, storeValue } from "@/lib/stored";
import { useSettings } from "./api";
import { followSystem } from "./follow-system";

const motion: SelectSetting = settingDefinitions.reduceMotion;
const storageKey = "reduceMotion";
const query = "(prefers-reduced-motion: reduce)";

export function motionReduced(choice: string, systemReduces: boolean) {
  if (choice === "on") return true;
  if (choice === "off") return false;
  return systemReduces;
}

export const motionIsReduced = () => document.documentElement.dataset.motion === "reduce";

export const canMove = (element: Element) => typeof element.animate === "function" && !motionIsReduced();

export function durationOf(root: CSSStyleDeclaration, name: string) {
  const value = root.getPropertyValue(name).trim();
  const amount = Number.parseFloat(value) || 0;
  return value.endsWith("ms") || !value.endsWith("s") ? amount : amount * 1000;
}

export function timing() {
  const root = getComputedStyle(document.documentElement);
  return {
    fade: durationOf(root, "--duration-quick"),
    collapse: durationOf(root, "--duration-surface"),
    easing: root.getPropertyValue("--ease-out").trim() || "ease-out",
  };
}

function setMotion(choice: string, systemReduces: boolean) {
  const root = document.documentElement;
  if (motionReduced(choice, systemReduces)) root.dataset.motion = "reduce";
  else delete root.dataset.motion;
}

export function applyCachedMotion() {
  setMotion(storedValue(storageKey) ?? motion.default, window.matchMedia(query).matches);
}

export function MotionSync() {
  const choice = useSettings().data?.reduceMotion;
  useEffect(() => {
    if (!choice) return undefined;
    storeValue(storageKey, choice);
    return followSystem(query, choice, (systemReduces) => setMotion(choice, systemReduces));
  }, [choice]);
  return null;
}
