import { useSyncExternalStore } from "react";

// Client values never change after mount, so there is nothing to subscribe to.
const subscribeNoop = () => () => {};

/** False on the server and during hydration, true afterwards: keeps the first client render matching SSR. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribeNoop, () => true, () => false);
}
