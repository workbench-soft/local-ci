export const expoAssets = [
  "date-model.ts",
  ...["picker", "controls", "days", "nav", "sheet"].map((name) => `date-${name}.tsx`),
];

const webComponents = [
  "web-button.css",
  "web-button.mjs",
  "web-accordion.mjs",
  "web-accordion.d.mts",
];
const androidComponents = ["WbsAccordion.kt"];

export const componentAssets = [
  ...webComponents,
  ...androidComponents,
  "web-button-example.html",
  "web-accordion-example.html",
];

export const stackFiles = {
  web: ["tokens.css", "tokens.ts", ...webComponents],
  expo: ["tokens.ts", ...expoAssets],
  android: ["android-values.xml", "android-values-night.xml", "WbsTokens.kt", ...androidComponents],
  ios: ["WbsTokens.swift"],
  json: ["tokens.json"],
};
