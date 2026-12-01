// On web, expo-sqlite keeps exclusive OPFS access handles for as long as its worker lives, so
// only one tab can have the library open. Each tab takes this Web Lock before opening it and
// holds it until the tab closes; a second tab waits for it instead of failing.
const LOCK_NAME = 'everycode-library';

const holdForever = () => new Promise<never>(() => {});

export async function acquireDatabaseLock(onWaiting: () => void): Promise<void> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) return;
  const gotIt = await new Promise<boolean>((resolve) => {
    void locks.request(LOCK_NAME, { ifAvailable: true }, (lock) => {
      resolve(lock !== null);
      return lock ? holdForever() : undefined;
    });
  });
  if (gotIt) return;
  onWaiting();
  await new Promise<void>((resolve) => {
    void locks.request(LOCK_NAME, () => {
      resolve();
      return holdForever();
    });
  });
}
