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

export const easingOf = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "ease-out";

export function timing() {
  const root = getComputedStyle(document.documentElement);
  return {
    fade: durationOf(root, "--duration-quick"),
    collapse: durationOf(root, "--duration-surface"),
    easing: easingOf("--ease-out"),
  };
}

export function startOnNextFrame(animation: Animation): Animation {
  animation.pause();
  const frame = requestAnimationFrame(() => {
    animation.startTime = performance.now();
  });
  animation.addEventListener("cancel", () => cancelAnimationFrame(frame));
  return animation;
}

const lateStart = 34;
const keyframeMeta = new Set(["offset", "computedOffset", "easing", "composite"]);
const onGpu = new Set(["opacity", "transform", "translate", "scale", "rotate", "filter", "backdropFilter"]);

function runsOnGpu(effect: KeyframeEffect) {
  return effect.getKeyframes().every((frame) => Object.keys(frame).every((name) => keyframeMeta.has(name) || onGpu.has(name)));
}

export function restartCssAnimationsOnTheirFrame() {
  document.addEventListener(
    "animationstart",
    (event) => {
      const target = event.target;
      if (!(target instanceof Element) || typeof target.getAnimations !== "function") return;
      const pseudo = event.pseudoElement || null;
      for (const animation of target.getAnimations({ subtree: pseudo !== null })) {
        const effect = animation.effect;
        if (!(effect instanceof KeyframeEffect) || effect.target !== target || effect.pseudoElement !== pseudo) continue;
        if (!("animationName" in animation) || animation.animationName !== event.animationName) continue;
        const now = document.timeline.currentTime;
        if (animation.playState !== "running" || effect.getTiming().delay !== 0 || typeof now !== "number" || typeof animation.startTime !== "number") continue;
        if (now - animation.startTime > lateStart && !runsOnGpu(effect)) animation.startTime = now;
      }
    },
    true,
  );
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
