// Only Android's rows draw their own switch (RowSwitch.android.tsx); SwitchRow uses the system's
// on iOS and web.
export function RowSwitch(_: { value: boolean; disabled: boolean }): null {
  return null;
}
