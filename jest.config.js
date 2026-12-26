// Event times depend on the device's zone, so the tests run in one, wherever they run.
process.env.TZ = 'America/Los_Angeles';

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest.setup.js'],
  // Only CI sets this, to a directory it caches between runs; locally Jest keeps its default.
  ...(process.env.JEST_CACHE_DIRECTORY ? { cacheDirectory: process.env.JEST_CACHE_DIRECTORY } : {}),
  // Anchored to <rootDir>: agent worktrees live under .claude/worktrees/, so a bare '/.claude/'
  // would ignore every test when run from inside one.
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/.expo/',
    '<rootDir>/.claude/',
    '<rootDir>/dist/',
    '<rootDir>/web/e2e/',
  ],
  // bwip-js's generic build (what the app bundles) is ESM-only behind an `import` export
  // condition; Jest runs CommonJS, so tests use the Node build, which has the same encoders and
  // the same `toSVG`.
  moduleNameMapper: {
    '^bwip-js/generic$': '<rootDir>/node_modules/bwip-js/dist/bwip-js-node.js',
  },
  modulePathIgnorePatterns: ['<rootDir>/.claude/', '<rootDir>/dist/'],
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|react-navigation|@react-navigation))',
  ],
};
