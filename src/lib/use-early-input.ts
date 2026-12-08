"use client";

import { useEffect, useEffectEvent, useRef } from "react";

/**
 * Picks up what was entered before React took over the page.
 *
 * The server's HTML is usable at once, so on a slow phone people start typing
 * before the scripts arrive. React leaves the field alone while it hydrates,
 * but its own state still says "empty" — and the next render wipes the text.
 * The same happens when the browser restores a form after going back.
 *
 * Attach the returned ref to a controlled field.
 */
export function useEarlyInput<T extends HTMLInputElement | HTMLSelectElement>(
  current: string,
  apply: (value: string) => void,
) {
  const ref = useRef<T>(null);
  const adopt = useEffectEvent(() => {
    const entered = ref.current?.value;
    if (entered !== undefined && entered !== current) apply(entered);
  });
  useEffect(() => adopt(), []);
  return ref;
}
