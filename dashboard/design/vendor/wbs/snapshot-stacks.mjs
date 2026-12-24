import { expoAssets, expoControls } from "./snapshot-expo.mjs";

export { expoAssets, expoControls };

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
  expo: ["tokens.ts", ...expoAssets, ...expoControls],
  android: ["android-values.xml", "android-values-night.xml", "WbsTokens.kt", ...androidComponents],
  ios: ["WbsTokens.swift"],
  json: ["tokens.json"],
};
