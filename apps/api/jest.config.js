/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  rootDir: '.',
  roots: ['<rootDir>/src', '<rootDir>/test'],
  testRegex: '\\.(e2e-spec|spec)\\.ts$',
  setupFiles: ['reflect-metadata'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  moduleNameMapper: {
    '^@dbpm/shared/domain$': '<rootDir>/../../packages/shared/src/domain.ts',
    '^@dbpm/shared$': '<rootDir>/../../packages/shared/src/domain.ts',
    '^@dbpm/shared/(.*)$': '<rootDir>/../../packages/shared/src/$1',
  },
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: {
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          esModuleInterop: true,
          target: 'ES2022',
          module: 'CommonJS',
          strict: true,
          skipLibCheck: true,
        },
      },
    ],
  },
};
