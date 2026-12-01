import { parseGtin } from './parsers/gs1';
import { type ParsedType, TYPE_NAMES } from './parsers/types';

/**
 * A code's secondary line: `<format> · <type>`, plus any qualifiers such as "created"
 * (DESIGN.md, "Copy"). Empty parts are dropped.
 */
export function secondaryLine(format: string, type: string, ...qualifiers: string[]): string {
  return [format, type, ...qualifiers].filter((part) => part.trim() !== '').join(' · ');
}

/**
 * The type part of the secondary line. A bare product number (an EAN or UPC GTIN, with no GS1
 * Application Identifiers) has none: its format already says what it is.
 */
export function typeName(parsedType: ParsedType, text: string): string {
  if (parsedType === 'gs1' && parseGtin(text)) return '';
  return TYPE_NAMES[parsedType] ?? '';
}
