import { createConfig } from '../core-sdk/eslint.base.js';

export default createConfig({
  tsconfigPath: './tsconfig.json',
  tsconfigRootDir: import.meta.dirname,
  ignores: ['src/__mocks__/**'],
  jest: true,
});
