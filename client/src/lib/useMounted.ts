import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

// false while the server renders and during hydration, true once the page runs in the browser.
// Pages that read localStorage or open a socket render their content only after this,
// so the server HTML and the first browser render match.
export function useMounted() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
