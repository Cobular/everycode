// Draws the open dialog (dialogs.android.ts) as Material 3's alert dialog, over whatever screen is
// showing. Back and a tap outside cancel it. The text styles are given because @expo/ui's Text
// doesn't take the dialog's own.
import { AlertDialog, Text, TextButton } from '@expo/ui/jetpack-compose';
import { useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';

import { answer, currentDialog, subscribe } from './dialogs.android';
import { MaterialHost } from './MaterialHost.android';
import { useTheme } from './theme';

export function DialogHost() {
  const { colors } = useTheme();
  const dialog = useSyncExternalStore(subscribe, currentDialog);
  if (!dialog) return null;
  const { id, title, message, confirmLabel, cancelLabel, destructive } = dialog;
  return (
    <View style={styles.host} pointerEvents="none">
      <MaterialHost style={styles.host}>
        <AlertDialog key={id} onDismissRequest={() => answer(id, false)}>
          <AlertDialog.Title>
            <Text style={{ typography: 'headlineSmall' }}>{title}</Text>
          </AlertDialog.Title>
          {message ? (
            <AlertDialog.Text>
              <Text style={{ typography: 'bodyMedium' }}>{message}</Text>
            </AlertDialog.Text>
          ) : null}
          <AlertDialog.ConfirmButton>
            <TextButton
              colors={destructive ? { contentColor: colors.destructive } : undefined}
              onClick={() => answer(id, true)}
            >
              <Text>{confirmLabel}</Text>
            </TextButton>
          </AlertDialog.ConfirmButton>
          {cancelLabel ? (
            <AlertDialog.DismissButton>
              <TextButton onClick={() => answer(id, false)}>
                <Text>{cancelLabel}</Text>
              </TextButton>
            </AlertDialog.DismissButton>
          ) : null}
        </AlertDialog>
      </MaterialHost>
    </View>
  );
}

// The dialog is a window of its own; its host only has to be somewhere.
const styles = StyleSheet.create({ host: { position: 'absolute', width: 1, height: 1 } });
