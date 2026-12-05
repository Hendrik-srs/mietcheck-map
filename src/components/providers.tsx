"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/**
 * App-wide client context. `reducedMotion="user"` makes every motion
 * component honour the OS "reduce motion" setting: transforms and layout
 * animations are skipped, opacity fades remain.
 */
export function Providers({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
