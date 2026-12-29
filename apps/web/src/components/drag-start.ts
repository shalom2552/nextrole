export const dragStart = { distance: 5, delay: 250, tolerance: 8 };

export const grip = { "data-grip": "" } as const;

export const onGrip = (target: EventTarget | null) => target instanceof Element && target.closest("[data-grip]") !== null;
