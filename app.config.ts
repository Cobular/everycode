// Extends app.json with values known only at build time.
import { execSync } from 'node:child_process';
import type { ConfigContext, ExpoConfig } from 'expo/config';

/** The commit being built (Settings → About → Version), or undefined outside a git checkout. */
function buildCommit(): string | undefined {
  try {
    const sha = execSync('git rev-parse --short=7 HEAD', {
      cwd: __dirname,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
    return sha || undefined;
  } catch {
    return undefined;
  }
}

export default ({ config }: ConfigContext): ExpoConfig =>
  ({
    ...config,
    extra: { ...config.extra, commit: buildCommit() },
  }) as ExpoConfig;
