/** Single Jest config for visualizer monorepo (framework + visualizer-vscode-ext + core-sdk) */
const sharedJestConfig = {
  preset: 'ts-jest/presets/default',
  testEnvironment: 'node',
  testMatch: ['**/__tests__/**/*.test.ts', '**/?(*.)+(spec|test).ts'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/src/test/', '/out/'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        useESM: false,
        tsconfig: {
          module: 'CommonJS',
          moduleResolution: 'node',
          esModuleInterop: true,
          allowSyntheticDefaultImports: true,
          jsx: 'react',
          lib: ['ES2020', 'DOM'],
        },
      },
    ],
  },
};

export default {
  coverageProvider: 'v8',
  coverageReporters: ['text', 'lcov', 'html', 'json-summary'],
  projects: [
    {
      displayName: 'framework',
      rootDir: '<rootDir>/packages/framework',
      ...sharedJestConfig,
      roots: ['<rootDir>/src'],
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
        '^@salesforce/metadata-core-sdk/test-helpers$': '<rootDir>/../core-sdk/src/sdk/utils/test-helpers/index.ts',
        '\\.css$': '<rootDir>/../../scripts/jest/styleMock.cjs',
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
      moduleNameMapper: {
        '^vscode$': '<rootDir>/../framework/src/__mocks__/vscode.ts',
        '^(\\.{1,2}/.*)\\.js$': '$1',
        '^@salesforce/metadata-core-sdk$': '<rootDir>/../core-sdk/src/index.ts',
        '^@salesforce/metadata-core-sdk/test-helpers$': '<rootDir>/../core-sdk/src/sdk/utils/test-helpers/index.ts',
        // Resolve the framework to its SOURCE (not built ESM dist) so ts-jest can
        // transform it under useESM:false — matches the web-adapter project's mapping.
        '^@salesforce/metadata-visualizer-core$': '<rootDir>/../framework/src/index.ts',
        '\\.svg$': '<rootDir>/src/__mocks__/styleMock.ts',
        '\\.css$': '<rootDir>/src/__mocks__/styleMock.ts',
        '\\.js\\?raw$': '<rootDir>/src/__mocks__/rawMock.ts',
      },
    },
    {
      displayName: 'core-sdk',
      rootDir: '<rootDir>/packages/core-sdk',
      ...sharedJestConfig,
      roots: ['<rootDir>/src'],
      collectCoverageFrom: [
        'src/**/*.ts',
        '!src/**/*.d.ts',
        '!src/**/__tests__/**',
        '!src/**/__mocks__/**',
        '!src/index.ts',
        '!src/**/types/**',
      ],
      moduleNameMapper: {
        '^(\\.{1,2}/.*)\\.js$': '$1',
        // Required: the vibe-edit UI tests (MarqueeSelection.hover, useVibeEdit.availability)
        // import modules that do a side-effect `import './x.css'`; without this stub
        // ts-jest tries to parse the stylesheet as JS and the suite fails to run.
        '\\.css$': '<rootDir>/../../scripts/jest/styleMock.cjs',
      },
    },
    {
      displayName: 'visualizer-web-adapter',
      rootDir: '<rootDir>/packages/visualizer-web-adapter',
      ...sharedJestConfig,
      roots: ['<rootDir>/src'],
      collectCoverageFrom: [
        'src/**/*.ts',
        '!src/**/*.d.ts',
        '!src/**/__tests__/**',
        '!src/index.ts',
        '!src/**/types/**',
      ],
      moduleNameMapper: {
        '^(\\.{1,2}/.*)\\.js$': '$1',
        '^@salesforce/metadata-core-sdk$': '<rootDir>/../core-sdk/src/index.ts',
        '^@salesforce/metadata-core-sdk/design-system$': '<rootDir>/../core-sdk/src/sdk/design-system/index.ts',
        '^@salesforce/metadata-core-sdk/test-helpers$': '<rootDir>/../core-sdk/src/sdk/utils/test-helpers/index.ts',
        '^@salesforce/metadata-visualizer-core$': '<rootDir>/../framework/src/index.ts',
        '\\.css$': '<rootDir>/../../scripts/jest/styleMock.cjs',
      },
    },
  ],
};
