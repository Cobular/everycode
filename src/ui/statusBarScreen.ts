interface State {
  index?: number;
  routes: readonly { name: string; state?: State }[];
}

/** The root stack's screens that iOS presents as sheets, and so everything opened over one. */
const SHEETS = ['editor', 'settings'];
/** Covers the whole screen, even from a sheet. */
const FULL_SCREEN = 'show/[id]';

/**
 * The route behind the status bar, from the root navigation state: 'index', 'library' or 'create'
 * for a tab, else the root stack's own name for it. An iOS sheet leaves the status bar on the
 * screen under it. Null before the tabs have a state.
 */
export function statusBarScreen(root: State | undefined, os: string): string | null {
  let screen: State['routes'][number] | undefined;
  let inSheet = false;
  // The root state holds one route, the root layout; the stack is its state.
  for (const route of root?.routes[0]?.state?.routes ?? []) {
    if (route.name === FULL_SCREEN) inSheet = false;
    else inSheet ||= os === 'ios' && SHEETS.includes(route.name);
    if (!inSheet) screen = route;
  }
  if (screen?.name !== '(tabs)') return screen?.name ?? null;
  const tabs = screen.state;
  return tabs?.routes[tabs.index ?? 0]?.name ?? null;
}
