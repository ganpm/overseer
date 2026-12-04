const moneyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactMoneyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

const signedPercentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

const percentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 0,
});

/** $1,234.56 */
export const formatMoney = (value: number) => moneyFormatter.format(value);

/** $1.2K, $3.4M; falls back to full precision below $1,000. */
export const formatCompactMoney = (value: number) =>
  Math.abs(value) < 1000 ? moneyFormatter.format(value) : compactMoneyFormatter.format(value);

/** $1.23/s */
export const formatMoneyRate = (value: number) => `${formatCompactMoney(value)}/s`;

/** +1.2% / −3.4% */
export const formatSignedPercent = (value: number) => signedPercentFormatter.format(value);

/** 45% */
export const formatPercent = (value: number) => percentFormatter.format(value);

/** Tailwind text class for a signed change: green up, red down. */
export const changeColorClass = (value: number) =>
  value > 1e-6 ? "text-(--healthy-foreground)" : value < -1e-6 ? "text-(--error-foreground)" : "text-muted-foreground";
