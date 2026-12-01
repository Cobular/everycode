/**
 * A code's secondary line: `<format> · <type>`, plus any qualifiers such as "created"
 * (DESIGN.md, "Copy"). Empty parts are dropped.
 */
export function secondaryLine(format: string, type: string, ...qualifiers: string[]): string {
  return [format, type, ...qualifiers].filter((part) => part.trim() !== '').join(' · ');
}
