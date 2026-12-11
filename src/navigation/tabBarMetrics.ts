/**
 * How far the floating tab bar sits above the bottom edge.
 *
 * Low on a phone with a home indicator — just clear of the indicator, not a
 * whole safe area above it — and a small margin where there is none. Shared
 * with anything that has to clear the bar, such as toasts.
 */
export function tabBarFloatGap(insetBottom: number): number {
  return insetBottom > 0 ? Math.max(insetBottom - 14, 12) : 12;
}
