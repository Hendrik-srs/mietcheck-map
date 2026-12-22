/**
 * Repeats a step that failed for a passing reason.
 *
 * The address import makes 400 requests in ten minutes, half of them to a
 * public server that now and then closes a connection. One such hiccup at
 * page 150 used to throw away the whole run. Only for steps that are safe to
 * repeat, which every import step is: they overwrite in place.
 */
export async function withRetry<T>(
  label: string,
  step: () => Promise<T>,
  waitsMs: number[] = [2_000, 10_000, 30_000],
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await step();
    } catch (error) {
      if (attempt >= waitsMs.length) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      console.warn(`  ! ${label}: ${reason} — next try in ${waitsMs[attempt] / 1000} s`);
      await new Promise((resolve) => setTimeout(resolve, waitsMs[attempt]));
    }
  }
}
