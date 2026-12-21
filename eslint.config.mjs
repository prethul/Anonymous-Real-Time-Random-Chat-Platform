import ts from "typescript-eslint";
export default [
  { ignores: ["**/.next/**", "**/dist/**", "**/next-env.d.ts"] },
  ...ts.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
    },
  },
];
