export const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.25, 1.5, 2] as const;

/** The largest scale at which a device of `deviceWidth` fits `available` px, never above 1. */
export function fitScale(available: number, deviceWidth: number | undefined): number {
  if (!deviceWidth || !(available > 0)) return 1;
  return Math.min(1, Math.floor((available / deviceWidth) * 1000) / 1000);
}

export function stepZoom(scale: number, direction: 1 | -1): number {
  const next = direction > 0 ? ZOOM_STEPS.find((s) => s > scale + 0.001) : [...ZOOM_STEPS].reverse().find((s) => s < scale - 0.001);
  return next ?? (direction > 0 ? ZOOM_STEPS.at(-1)! : ZOOM_STEPS[0]);
}
