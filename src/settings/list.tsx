// The pieces of a Settings list on iOS: a SwiftUI Form and its standard rows. Android draws the
// same pieces as a Material 3 Expressive list (list.android.tsx).
import { FieldGroup, Host, Icon, ListItem, Picker, Row, Switch, Text } from '@expo/ui';

import { useTheme } from '@/ui/theme';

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
  return <Text textStyle={{ color: colors.secondaryText }}>{children}</Text>;
}

/** A label and its value. With `onPress` it opens something, marked with a chevron. */
export function ValueRow({ label, value, onPress, chevron = true }: ValueRowProps) {
  const { colors } = useTheme();
  const text = value ? <Value>{value}</Value> : null;
  return (
    <ListItem
      onPress={onPress}
      trailing={
        onPress && chevron ? (
          <Row spacing={6} alignment="center">
            {text}
            <Icon name="chevron.right" size={13} color={colors.separator} />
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

/** A row that picks one of a few options from a menu. */
export function MenuRow<T extends string>({ label, options, value, onChange }: MenuRowProps<T>) {
  return (
    <ListItem
      trailing={
        <Picker accessibilityLabel={label} selectedValue={value} onValueChange={onChange}>
          {options.map((o) => (
            <Picker.Item key={o.value} label={o.label} value={o.value} />
          ))}
        </Picker>
      }
    >
      {label}
    </ListItem>
  );
}
