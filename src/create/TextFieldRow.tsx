// A row of the Editor's form that is typed into (DESIGN.md, "Editor"). The whole row belongs to
// its field: a tap on the label or the padding focuses it. iOS and web put the label beside the
// value, as Settings does, and above it when the text is large; Android puts it above, as in
// Material's text fields.
import {
  type ComponentRef,
  type ReactNode,
  type Ref,
  useCallback,
  useId,
  useRef,
  useState,
} from 'react';
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputProps,
  type TextStyle,
  useWindowDimensions,
  View,
} from 'react-native';

import { Button } from '@/ui/Button';
import { fitText } from '@/ui/fitText';
import { font, monoFontFamily, spacing, typography, useTheme } from '@/ui/theme';
import { Txt } from '@/ui/Txt';

import { lacksReturn } from './fieldEntry';
import { LARGE_TEXT } from './textSize';

export type TextInputRef = ComponentRef<typeof TextInput>;

const MATERIAL = Platform.OS === 'android';

export interface TextFieldRowProps extends TextInputProps {
  ref?: Ref<TextInputRef>;
  /** Names the field for screen readers, and is drawn unless `hideLabel`. */
  label: string;
  /** The section header already says it. */
  hideLabel?: boolean;
  /** iOS and web: the labels' column, so a section's values line up. */
  labelWidth?: number;
  mono?: boolean;
  /** A control at the end of the row (reveal, ±). */
  trailing?: ReactNode;
  /** Return's action, for the iOS keypads that have no Return key. Without it, Done. */
  onNext?(): void;
}

export function TextFieldRow({
  ref,
  label,
  hideLabel = false,
  labelWidth = 96,
  mono = false,
  trailing,
  onNext,
  onFocus,
  onBlur,
  ...input
}: TextFieldRowProps) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  const field = useRef<TextInputRef | null>(null);
  const setRef = useCallback(
    (el: TextInputRef | null) => {
      field.current = el;
      if (typeof ref === 'function') ref(el);
      else if (ref) ref.current = el;
    },
    [ref]
  );
  const accessory = `keypad-${useId()}`;
  const keypad = lacksReturn(input);

  const beside = !hideLabel && !MATERIAL && !input.multiline && fontScale < LARGE_TEXT;

  return (
    <>
      {/* Beside the row, not in it, so a tap on the bar is not a tap on the row; and before it,
          so the bar is attached by the time a field that starts focused brings up its keypad. */}
      {keypad ? (
        // React Native leaves an empty view here, as wide as the screen, that takes the taps of the
        // row above once the view has been reused. So it stands off the screen; the bar doesn't.
        <InputAccessoryView nativeID={accessory} style={styles.offScreen}>
          <View style={[styles.keypadBar, { height: 40 + 20 * fontScale }]}>
            <Button
              label={input.returnKeyType === 'next' ? 'Next' : 'Done'}
              onPress={onNext ?? Keyboard.dismiss}
            />
          </View>
        </InputAccessoryView>
      ) : null}
      <Pressable
        // The text field is the control; this only widens where a tap reaches it.
        accessible={false}
        focusable={false}
        tabIndex={-1}
        onPress={() => field.current?.focus()}
        style={styles.row}
      >
        <View style={[styles.field, beside && styles.beside]}>
          {hideLabel ? null : (
            <Txt
              aria-hidden
              variant={beside ? 'body' : 'footnote'}
              color={
                beside
                  ? colors.text
                  : MATERIAL && focused
                    ? colors.accentText
                    : colors.secondaryText
              }
              style={beside && { width: labelWidth * fontScale }}
            >
              {label}
            </Txt>
          )}
          <TextInput
            ref={setRef}
            accessibilityLabel={label}
            placeholderTextColor={colors.secondaryText}
            clearButtonMode={trailing ? 'never' : 'while-editing'}
            cursorColor={colors.accent}
            selectionColor={colors.accent}
            {...input}
            inputAccessoryViewID={keypad ? accessory : undefined}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            style={[
              mono ? styles.mono : typography.body,
              styles.input,
              beside && styles.flex,
              input.multiline
                ? [styles.multiline, hideLabel && styles.multilineAlone]
                : styles.singleLine,
              fitText(24, fontScale),
              NO_OUTLINE,
              { color: colors.text },
            ]}
          />
        </View>
        {trailing}
      </Pressable>
    </>
  );
}

// Web draws a focus ring around inputs; the row is the field here, as on iOS. React Native's
// types only know solid, dotted and dashed outlines.
const NO_OUTLINE = { outlineStyle: 'none' } as unknown as TextStyle;

const styles = StyleSheet.create({
  row: {
    minHeight: spacing.rowMinHeight,
    paddingHorizontal: spacing.rowPadding,
    paddingVertical: MATERIAL ? 8 : 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  field: { flex: 1, minWidth: 0 },
  beside: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  input: { padding: 0 },
  // iOS sets a one-line field's text low in a line height taller than its own.
  singleLine: {
    minHeight: MATERIAL ? 24 : 36,
    lineHeight: MATERIAL ? 24 : undefined,
  },
  // One line tall until it holds more, so a short text has the same space above and below. The
  // web's doesn't grow, so it starts at two.
  multiline: {
    minHeight: Platform.OS === 'web' ? 44 : undefined,
    textAlignVertical: 'top',
    paddingVertical: 4,
  },
  // Without a label above it, one line makes a row of the usual height.
  multilineAlone: { paddingVertical: MATERIAL ? 8 : 11 },
  mono: {
    fontFamily: monoFontFamily,
    fontSize: font('footnote').fontSize,
    lineHeight: 20,
  },
  offScreen: { top: -10000 },
  // Its height is set, for the text size, as it is measured before the SwiftUI button is.
  keypadBar: {
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.screenMargin,
    paddingBottom: 8,
  },
});
