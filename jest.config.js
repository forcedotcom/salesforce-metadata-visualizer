/** Single Jest config for visualizer monorepo (framework + visualizer-vscode-ext) */
const sharedJestConfig = {
  preset: 'ts-jest/presets/default',
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.ts', '**/?(*.)+(spec|test).ts'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/src/test/', '/out/'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  coverageProvider: 'v8',
  coverageReporters: ['text', 'lcov', 'html', 'json'],
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        useESM: false,
        tsconfig: {
          module: 'CommonJS',
          moduleResolution: 'node',
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
        },
      },
    ],
  },
};

export default {
  projects: [
    {
      displayName: 'framework',
      rootDir: '<rootDir>/packages/framework',
      ...sharedJestConfig,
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
        '^@salesforce/metadata-core-sdk$': '<rootDir>/../core-sdk/src/index.ts',
      },
    },
    {
      displayName: 'visualizer-vscode-ext',
      rootDir: '<rootDir>/packages/visualizer-vscode-ext',
      ...sharedJestConfig,
      roots: ['<rootDir>/src'],
      collectCoverageFrom: [
        'src/**/*.ts',
        '!src/**/*.d.ts',
        '!src/**/__tests__/**',
        '!src/test/**',
        '!src/**/*.test.ts',
      ],
      coverageReporters: ['text', 'lcov', 'html'],
      moduleNameMapper: {
        '^vscode$': '<rootDir>/../framework/src/__mocks__/vscode.ts',
        '^(\\.{1,2}/.*)\\.js$': '$1',
      },
    },
  ],
};
