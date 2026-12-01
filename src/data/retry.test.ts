import { isFileLockError, retryWhileLocked } from './retry';

// The DOMException Chrome throws from createSyncAccessHandle() while another worker holds it.
const lockError = Object.assign(
  new Error(
    "Failed to execute 'createSyncAccessHandle' on 'FileSystemFileHandle': Access Handles cannot be created if there is another open Access Handle or Writable stream associated with the same file."
  ),
  { name: 'NoModificationAllowedError' }
);

describe('isFileLockError', () => {
  it('recognises the OPFS access-handle error', () => {
    expect(isFileLockError(lockError)).toBe(true);
    expect(isFileLockError({ name: 'NoModificationAllowedError' })).toBe(true);
  });

  it('ignores other failures', () => {
    expect(isFileLockError(new Error('SQLITE_CORRUPT: database disk image is malformed'))).toBe(
      false
    );
    expect(isFileLockError(null)).toBe(false);
  });
});

describe('retryWhileLocked', () => {
  const sleep = jest.fn(async () => {});
  beforeEach(() => sleep.mockClear());

  it('retries a lock error until it clears, doubling the wait', async () => {
    let calls = 0;
    const result = await retryWhileLocked(
      async () => {
        calls += 1;
        if (calls < 3) throw lockError;
        return 'open';
      },
      { sleep }
    );
    expect(result).toBe('open');
    expect(sleep.mock.calls).toEqual([[250], [500]]);
  });

  it('gives up after the last attempt', async () => {
    await expect(
      retryWhileLocked(
        async () => {
          throw lockError;
        },
        { attempts: 3, sleep }
      )
    ).rejects.toBe(lockError);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('does not retry other errors', async () => {
    const other = new Error('SQLITE_CORRUPT');
    await expect(
      retryWhileLocked(
        async () => {
          throw other;
        },
        { sleep }
      )
    ).rejects.toBe(other);
    expect(sleep).not.toHaveBeenCalled();
  });
});
