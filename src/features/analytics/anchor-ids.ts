/** Anchor id for a throughput chart card, shared by the card and the outline. */
export const throughputChartId = (resourceName: string) =>
  `throughput-chart-${resourceName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
