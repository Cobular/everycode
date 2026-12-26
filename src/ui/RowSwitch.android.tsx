// The switch at the end of a SwitchRow on Android: Material 3's, from Jetpack Compose. React
// Native's own is the older AppCompat switch. It only shows the value, as in Material's own
// lists: the row is what takes the tap and what TalkBack reads (SwitchRow).
import { Switch } from '@expo/ui/jetpack-compose';
import { StyleSheet, View } from 'react-native';

import { MaterialHost } from './MaterialHost.android';

export function RowSwitch({ value, disabled }: { value: boolean; disabled: boolean }) {
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <MaterialHost style={styles.switch}>
        <Switch value={value} enabled={!disabled} />
      </MaterialHost>
    </View>
  );
}

// Material's own size, given here so the row doesn't jump once Compose has measured it.
const styles = StyleSheet.create({ switch: { width: 52, height: 32 } });
