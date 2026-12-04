/* The accent colours a person can choose (their colours live in css/app.css, light and dark).
   Kept separate from accent.js so the tests can read it without a browser. */
export const NEW_USER_ACCENT = "indigo";
export const ACCENTS = [
  { key: NEW_USER_ACCENT, label: "Indigo" },
  { key: "mint", label: "Mint" },
  { key: "emerald", label: "Emerald" },   // Phase 8: four more
  { key: "teal", label: "Teal" },
  { key: "ocean", label: "Ocean" },
  { key: "sky", label: "Sky" },
  { key: "lavender", label: "Lavender" },
  { key: "purple", label: "Purple" },
  { key: "rose", label: "Rose" },
  { key: "coral", label: "Coral" },
  { key: "amber", label: "Amber" },
];
/** Phase 8: "custom" is your own colour (accentHex on your login), adjusted by js/ui/palette.js so text
    and buttons stay readable. */
export const CUSTOM_ACCENT = "custom";
/** Phase 13A: Indigo is the default for everyone (it was Mint). Mint stays in the list as a choice. */
export const DEFAULT_ACCENT = NEW_USER_ACCENT;
/** This device's saved copy of a look records the version it was written by. Copies written before
    Phase 13A (version 13) hold the accent that was SHOWN (often the old Mint default), not one that was
    chosen, so their accent isn't trusted (Phase 13A.2). */
export const LOOK_VERSION = 13;
