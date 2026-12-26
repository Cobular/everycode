// The pieces of a Settings list on iOS: a SwiftUI Form and its standard rows. Android draws the
// same pieces as a Material 3 Expressive list (list.android.tsx).
import { FieldGroup, Host, Icon, ListItem, Row, Switch, Text } from '@expo/ui';
import { LabeledContent, Picker, Text as Option } from '@expo/ui/swift-ui';
import { multilineTextAlignment, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';

import { useTheme, withAlpha } from '@/ui/theme';

import type { ActionRowProps, MenuRowProps, SettingsListProps, ValueRowProps } from './list.types';

export function SettingsList({ children }: SettingsListProps) {
  const { scheme } = useTheme();
  return (
    <Host style={{ flex: 1 }} colorScheme={scheme}>
      <FieldGroup>{children}</FieldGroup>
    </Host>
  );
}

// FieldGroup recognises its sections and their footers by component, so these stay unwrapped.
export const SettingsSection = FieldGroup.Section;
export const SettingsFooter = FieldGroup.SectionFooter;
export const SwitchRow = Switch;

function Value({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text
      textStyle={{ color: colors.secondaryText }}
      modifiers={[multilineTextAlignment('trailing')]}
    >
      {children}
    </Text>
  );
}

/** The system's tertiary label, which its own lists draw chevrons in. */
function useChevronColor(): string {
  return useTheme().scheme === 'dark' ? withAlpha('#EBEBF5', 0.3) : withAlpha('#3C3C43', 0.3);
}

/** A label and its value. With `onPress` it opens something, marked with a chevron. */
export function ValueRow({ label, value, onPress, chevron = true }: ValueRowProps) {
  const chevronColor = useChevronColor();
  const text = value ? <Value>{value}</Value> : null;
  // Only a value: not a button, for VoiceOver.
  if (!onPress) return <LabeledContent label={label}>{text}</LabeledContent>;
  return (
    <ListItem
      onPress={onPress}
      trailing={
        chevron ? (
          <Row spacing={6} alignment="center">
            {text}
            <Icon name="chevron.right" size={13} color={chevronColor} />
          </Row>
        ) : (
          text
        )
      }
    >
      {label}
    </ListItem>
  );
}

/** A row that does something right away, in the accent colour (or destructive red). */
export function ActionRow({ label, onPress, destructive = false }: ActionRowProps) {
  const { colors } = useTheme();
  return (
    <ListItem onPress={onPress}>
      <Text textStyle={{ color: destructive ? colors.destructive : colors.accentText }}>
        {label}
      </Text>
    </ListItem>
  );
}

/** A row that picks one of a few options from a menu: SwiftUI's own menu row. */
export function MenuRow<T extends string>({ label, options, value, onChange }: MenuRowProps<T>) {
  return (
    <Picker
      label={label}
      selection={value}
      onSelectionChange={onChange}
      modifiers={[pickerStyle('menu')]}
    >
      {options.map((o) => (
        <Option key={o.value} modifiers={[tag(o.value)]}>
          {o.label}
        </Option>
      ))}
    </Picker>
  );
}
