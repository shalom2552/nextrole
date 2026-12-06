import { MouseSensor, type SensorProps, TouchSensor, type TouchSensorOptions, useSensor } from "@dnd-kit/core";

export const dragStart = { distance: 5, delay: 250, tolerance: 8 };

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

export function usePressSensors() {
  return [useSensor(MouseSensor, mouseDrag), useSensor(HoldTouchSensor, touchDrag)] as const;
}
