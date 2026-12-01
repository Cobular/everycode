/**
 * True for the error OPFS raises when another worker still holds a file's access handle, as
 * happens for a moment after a reload while the old page's worker shuts down.
 */
export function isFileLockError(e: unknown): boolean {
  const name = (e as { name?: unknown } | null)?.name;
  const message = e instanceof Error ? e.message : String(e);
  return (
    name === 'NoModificationAllowedError' ||
    /NoModificationAllowed|Access Handles cannot be created|already (?:has|holds) an? (?:open )?(?:access )?handle/i.test(
      message
    )
  );
}

/** Runs `fn`, retrying with doubling delays while it fails with a file-lock error. */
export async function retryWhileLocked<T>(
  fn: () => Promise<T>,
  { attempts = 6, firstDelayMs = 250, sleep = defaultSleep } = {}
): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= attempts || !isFileLockError(e)) throw e;
      await sleep(firstDelayMs * 2 ** (i - 1));
    }
  }
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
