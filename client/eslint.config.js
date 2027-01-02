import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";

export default [
  { ignores: ["dist/**", "node_modules/**"] },
  js.configs.recommended,
  react.configs.flat.recommended,
  react.configs.flat["jsx-runtime"],
  reactHooks.configs.flat.recommended,
  {
    files: ["**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: "detect" } },
    rules: {
      // Real mistakes stay as errors (from the recommended sets above).
      // Style-level rules only warn, so lint fails CI only for genuine bugs.
      "no-unused-vars": ["warn", { varsIgnorePattern: "^[A-Z_]", argsIgnorePattern: "^_" }],
      "react/prop-types": "off",
      "react/no-unescaped-entities": "warn",
      // Performance hint from the newer React rules, not a bug. Existing code trips it often.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  {
    files: ["*.config.js", "vite.config.js", "tailwind.config.js", "postcss.config.js"],
    languageOptions: { globals: globals.node },
  },
];
