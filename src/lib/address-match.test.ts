import { describe, expect, it } from "vitest";

import { matchHouse, normalizeStreet, parseAddress, streetMatch, type House } from "./address-match";

const house = (street: string, number: string, postcode: string | null = null): House => ({
  street,
  number,
  postcode,
  lat: 52.5,
  lon: 13.4,
});
const typed = (text: string) => parseAddress(text, "Berlin");

describe("parseAddress", () => {
  it.each([
    ["Sonnenallee 100, 12045 Berlin", "Sonnenallee", 100, null, "12045"],
    ["sonnenallee 100 12045", "sonnenallee", 100, null, "12045"],
    ["Kantstr. 12a", "Kantstr.", 12, "a", null],
    ["Prenzlauer Allee 45 B, Berlin", "Prenzlauer Allee", 45, "b", null],
    ["Kantstraße 12-14", "Kantstraße", 12, null, null],
    ["12045 Berlin, Sonnenallee 100", "Sonnenallee", 100, null, "12045"],
    ["Straße des 17. Juni 135", "Straße des 17. Juni", 135, null, null],
    ["Straße 46 12", "Straße 46", 12, null, null],
    ["Sonnenallee Nr. 100", "Sonnenallee", 100, null, null],
    ["Berliner Straße 7", "Berliner Straße", 7, null, null],
    ["Sonnenallee", "Sonnenallee", null, null, null],
  ])("%s", (text, street, number, letter, postcode) => {
    expect(typed(text)).toEqual({ street, number, letter, postcode });
  });
});

describe("streetMatch", () => {
  it("sees through spelling habits", () => {
    for (const s of ["Karl-Marx-Str.", "karl marx strasse", "Karl-Marx-Straße"]) {
      expect(normalizeStreet(s)).toBe("karl marx straße");
    }
    expect(streetMatch("Kantstr", "Kantstraße")).toBe(2);
  });

  it("forgives a typo but not a different street", () => {
    expect(streetMatch("Sonnenalle", "Sonnenallee")).toBe(1);
    expect(streetMatch("Potsdamer Platz", "Marlene-Dietrich-Platz")).toBe(0);
    expect(streetMatch("Kantstraße", "Neue Kantstraße")).toBe(0);
    expect(streetMatch("Ringstraße", "Bingstraße")).toBe(0);
  });
});

describe("matchHouse", () => {
  it("never settles for another house number", () => {
    // What the geocoder really returns for this typo, in this order.
    const hits = [house("Sonnenallee", "255", "12057"), house("Sonnenallee", "100", "12045")];
    expect(matchHouse(hits, typed("Sonnenalle 100"))).toMatchObject({
      kind: "found",
      house: { number: "100" },
    });
    expect(matchHouse(hits, typed("Sonnenallee 999"))).toEqual({ kind: "none" });
  });

  it("asks when the same address exists several times", () => {
    const hits = ["10827", "10317", "13158"].map((plz) => house("Hauptstraße", "5", plz));
    expect(matchHouse(hits, typed("Hauptstraße 5"))).toEqual({
      kind: "ambiguous",
      postcodes: ["10317", "10827", "13158"],
    });
    expect(matchHouse(hits, typed("Hauptstraße 5, 10317"))).toMatchObject({
      kind: "found",
      house: { postcode: "10317" },
    });
  });

  it("prefers the right letter and falls back to the plain number", () => {
    const hits = [house("Kantstraße", "12A", "10623"), house("Kantstraße", "12", "10623")];
    expect(matchHouse(hits, typed("Kantstraße 12"))).toMatchObject({ house: { number: "12" } });
    expect(matchHouse(hits, typed("Kantstraße 12a"))).toMatchObject({ house: { number: "12A" } });
    expect(matchHouse(hits, typed("Kantstraße 12c"))).toMatchObject({ house: { number: "12" } });
  });
});
