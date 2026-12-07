export const EASE = [0.16, 1, 0.3, 1] as const;

const EUR = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const EUR2 = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const eur = (value: number) => EUR.format(value);
export const eur2 = (value: number) => EUR2.format(value);
export const pct = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toLocaleString("de-DE", {
    maximumFractionDigits: 0,
  })} %`;
