import baseConfig from '../../jest.base.js';

export default {
  ...baseConfig,
  roots: ['<rootDir>/src'],
  verbose: true,
  testTimeout: 10000,
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/**/__tests__/**',
    '!src/**/__mocks__/**',
    '!src/test/**',
    '!src/extension.ts',
    '!src/index.ts',
    '!src/**/I*.ts',
    '!src/**/index.ts',
    '!src/**/types/**',
  ],
  moduleNameMapper: {
    '^vscode$': '<rootDir>/src/__mocks__/vscode.ts',
    '^(\\.{1,2}/.*)\\.js$': '$1',
    // Resolve core-sdk to source so Jest (CJS) can compile it; package remains ESM-only for distribution
    '^@salesforce/metadata-core-sdk$': '<rootDir>/../core-sdk/src/index.ts',
  },
};
