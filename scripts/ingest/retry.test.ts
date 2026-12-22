import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { withRetry } from "./retry";

describe("withRetry", () => {
  beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  it("carries on after a hiccup", async () => {
    const step = vi.fn().mockRejectedValueOnce(new Error("other side closed")).mockResolvedValue("page");
    expect(await withRetry("page 149", step, [0, 0])).toBe("page");
    expect(step).toHaveBeenCalledTimes(2);
  });

  it("gives up with the original error when it stays broken", async () => {
    const step = vi.fn().mockRejectedValue(new Error("HTTP 500"));
    await expect(withRetry("page 1", step, [0, 0])).rejects.toThrow("HTTP 500");
    expect(step).toHaveBeenCalledTimes(3);
  });
});
