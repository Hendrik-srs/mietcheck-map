import { describe, expect, it } from "vitest";

import { parseGermanNumber } from "./parse-number";

describe("parseGermanNumber", () => {
  it.each([
    ["850", 850],
    ["62,5", 62.5],
    ["62.5", 62.5],
    ["1.250", 1250],
    ["1.250,50", 1250.5],
    ["1250,5 €", 1250.5],
    [" 48 m² ", 48],
    ["12.345.678", 12345678],
  ])("%s → %d", (text, value) => {
    expect(parseGermanNumber(text)).toBe(value);
  });

  it.each(["", "abc", "-5", "1,2,3", "5,", "1.2.3", ",5"])("rejects %j", (text) => {
    expect(parseGermanNumber(text)).toBeNaN();
  });
});
