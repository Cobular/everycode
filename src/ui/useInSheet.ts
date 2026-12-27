import { useRoute } from 'expo-router';
import { useNavigationState } from 'expo-router/react-navigation';
import { Platform } from 'react-native';

/** The root stack's screens that iOS presents as sheets. */
const SHEETS = ['editor', 'settings'];

/**
 * True for a screen opened over one of the app's sheets on iOS. It is a sheet too, whatever its own
 * options say: below the status bar, and with no Back, so it needs a Close.
 */
export function useInSheet(): boolean {
  const { key } = useRoute();
  const overSheet = useNavigationState(({ routes }) =>
    routes
      .slice(
        0,
        routes.findIndex((r) => r.key === key)
      )
      .some((r) => SHEETS.includes(r.name))
  );
  return Platform.OS === 'ios' && overSheet;
}
