import { MouseSensor, PointerSensor, type SensorProps, TouchSensor, type TouchSensorOptions, useSensor } from "@dnd-kit/core";
import type { PointerEvent as ReactPointerEvent } from "react";

export const dragStart = { distance: 5, delay: 250, tolerance: 8 };

export const grip = { "data-grip": "" } as const;

export const onGrip = (target: EventTarget | null) => target instanceof Element && target.closest("[data-grip]") !== null;

const mouseDrag = { activationConstraint: { distance: dragStart.distance } };

const touchDrag = { activationConstraint: { delay: dragStart.delay, tolerance: dragStart.tolerance } };

class HoldTouchSensor extends TouchSensor {
  constructor(props: SensorProps<TouchSensorOptions>) {
    let lifted = false;
    super({
      ...props,
      onStart: (coordinates) => {
        lifted = true;
        props.onStart(coordinates);
      },
    });
    const pressed = props.event.target;
    const lift = new AbortController();
    const on = { signal: lift.signal, passive: false };
    pressed?.addEventListener(
      "touchend",
      (event) => {
        lift.abort();
        if (lifted) event.preventDefault();
      },
      on,
    );
    pressed?.addEventListener("touchcancel", () => lift.abort(), on);
  }
}

class GripTouchSensor extends PointerSensor {
  static override activators = [
    { eventName: "onPointerDown" as const, handler: ({ nativeEvent }: ReactPointerEvent) => nativeEvent.isPrimary && nativeEvent.pointerType === "touch" && onGrip(nativeEvent.target) },
  ];
}

export function usePressSensors() {
  return [useSensor(MouseSensor, mouseDrag), useSensor(HoldTouchSensor, touchDrag), useSensor(GripTouchSensor, mouseDrag)] as const;
}
