import type { StyleProp, ViewStyle } from 'react-native';

export interface ButtonProps {
  label: string;
  onPress(): void;
  /**
   * `filled` is the screen's one main action; `tonal` a secondary action with a quiet fill;
   * `plain` is text only. Defaults to `tonal`.
   */
  variant?: 'filled' | 'tonal' | 'plain';
  destructive?: boolean;
  disabled?: boolean;
  /** Stretch across the space the parent gives it, instead of hugging the label. */
  fill?: boolean;
  /** Over the camera, which is dark in both themes. */
  onCamera?: boolean;
  style?: StyleProp<ViewStyle>;
}
