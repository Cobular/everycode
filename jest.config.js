/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // Only CI sets this, to a directory it caches between runs; locally Jest keeps its default.
  ...(process.env.JEST_CACHE_DIRECTORY ? { cacheDirectory: process.env.JEST_CACHE_DIRECTORY } : {}),
  // Anchored to <rootDir>: agent worktrees live under .claude/worktrees/, so a bare '/.claude/'
  // would ignore every test when run from inside one.
  testPathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/.expo/',
    '<rootDir>/.claude/',
    '<rootDir>/dist/',
  ],
  modulePathIgnorePatterns: ['<rootDir>/.claude/', '<rootDir>/dist/'],
  transformIgnorePatterns: [
    'node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|react-navigation|@react-navigation))',
  ],
};
