import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", ".vscode-test/**"] },
  ...tseslint.configs.recommended,
);
