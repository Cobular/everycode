// Asks before the Editor closes on unsaved changes, in the action sheet the HIG calls for when a
// sheet is swiped away ("Sheets").
import { ActionSheetIOS } from 'react-native';

export function confirmDiscard(): Promise<boolean> {
  return new Promise((resolve) => {
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: ['Discard Changes', 'Keep Editing'],
        destructiveButtonIndex: 0,
        cancelButtonIndex: 1,
      },
      (index) => resolve(index === 0)
    );
  });
}
