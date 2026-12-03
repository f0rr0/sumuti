import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import next from "ultracite/oxlint/next";
import react from "ultracite/oxlint/react";
import shadcn from "ultracite/oxlint/shadcn";

export default defineConfig({
  env: core.env,
  extends: [core, react, next, shadcn],
  jsPlugins: shadcn.jsPlugins,
  ignorePatterns: [...core.ignorePatterns, "public/ocr/**"],
  overrides: [
    {
      files: ["src/lib/read-file.ts", "src/lib/store.ts"],
      rules: { "eslint/no-await-in-loop": "off" },
    },
    {
      files: ["src/components/ui/**"],
      rules: {
        "jsx-a11y/prefer-tag-over-role": "off",
        "jsx-a11y/label-has-associated-control": "off",
      },
    },
  ],
  rules: {
    "eslint/func-style": "off",
    "eslint/no-void": "off",
    "eslint/no-use-before-define": ["error", { functions: false }],
    "eslint/prefer-destructuring": "off",
    "eslint/prefer-named-capture-group": "off",
    "react/todo": "off",
    "typescript/consistent-type-definitions": "off",
    "unicorn/catch-error-name": "off",
  },
});
