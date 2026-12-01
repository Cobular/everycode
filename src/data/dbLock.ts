// iOS and Android: one app process owns the database, so there is nothing to wait for.
export async function acquireDatabaseLock(_onWaiting: () => void): Promise<void> {}
