// Parts that the date picker gained later. An older snapshot lacks them.
const expoDateParts = ["date-choices.tsx", "date-layout.ts", "date-limits.ts", "date-months.tsx"];

export const expoAssets = [
  "date-model.ts",
  ...expoDateParts,
  ...["picker", "controls", "days", "nav", "sheet"].map((name) => `date-${name}.tsx`),
];

// React Native controls in design/react-native/. The list grows, so an older snapshot holds fewer.
export const expoControls = [
  ...[
    "action-look",
    "busy",
    "field-look",
    "keys",
    "motion",
    "overflow",
    "placement",
    "press-look",
    "roving",
    "surface",
    "theme",
  ].map((name) => `wbs-${name}.ts`),
  ...[
    "accordion",
    "alert",
    "anchored",
    "announcer",
    "button",
    "card",
    "checkbox",
    "choice-row",
    "dialog",
    "disclosure-header",
    "empty-state",
    "field-label",
    "field-note",
    "glyph",
    "icon-button",
    "list-row",
    "menu-list",
    "menu",
    "modal-frame",
    "panel",
    "popover-surface",
    "popover",
    "pressable",
    "progress",
    "provider",
    "radio-group",
    "radio-ring",
    "scroll",
    "segmented-control",
    "select-dom",
    "select-list",
    "select-options",
    "search-mark",
    "segment",
    "select",
    "sheet",
    "spinner",
    "switch",
    "tabs",
    "text-field",
    "text",
    "text-input",
    "toast",
    "toolbar",
    "tooltip",
  ].map((name) => `wbs-${name}.tsx`),
];

/** What a snapshot from an earlier revision can lack. */
export const expoNewer = [...expoDateParts, ...expoControls];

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
