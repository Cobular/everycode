/**
 * GS1 Application Identifier table (GS1 General Specifications, section 3), covering the AIs
 * found on products, logistics labels, healthcare and coupons.
 *
 * `spec` uses the GS1 format notation: N = digits, X = GS1 alphanumerics, "N14" fixed length,
 * "X..20" variable up to 20, "N3+X..9" a fixed part followed by a variable part.
 */

export type AiKind =
  | 'plain'
  /** YYMMDD; DD = 00 means the month only. */
  | 'date'
  /** YYMMDDhhmm. */
  | 'datetime'
  /** The AI's last digit is the number of decimal places. */
  | 'decimal'
  /** N3 ISO 4217 currency followed by an amount; the AI's last digit is the decimals. */
  | 'currency-decimal';

export interface AiDef {
  ai: string;
  /** Short display name, e.g. "Expiry date". */
  label: string;
  spec: string;
  kind: AiKind;
  /** Unit appended to decimal values, e.g. "kg". */
  unit?: string;
  /** The first `checkLength` digits (or the whole value) end in a GS1 mod-10 check digit. */
  check?: number;
  /** Total data length when fixed; undefined when variable. */
  fixed?: number;
  /** Maximum data length. */
  max: number;
  numeric: boolean;
}

/** First two digits of the AIs whose element strings never need an FNC1 separator. */
export const PREDEFINED_LENGTH_PREFIXES = [
  '00',
  '01',
  '02',
  '03',
  '04',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
  '19',
  '20',
  '31',
  '32',
  '33',
  '34',
  '35',
  '36',
  '41',
];

function lengthsOf(spec: string): { fixed?: number; max: number; numeric: boolean } {
  let total = 0;
  let variable = false;
  for (const part of spec.split('+')) {
    const m = /^([NXYZ])(\.\.)?(\d+)$/.exec(part);
    if (!m) throw new Error(`Bad AI spec ${spec}`);
    total += Number(m[3]);
    if (m[2]) variable = true;
  }
  return { fixed: variable ? undefined : total, max: total, numeric: !/[XYZ]/.test(spec) };
}

type Row = [ai: string, label: string, spec: string, kind?: AiKind, extra?: Partial<AiDef>];

const ROWS: Row[] = [
  ['00', 'SSCC', 'N18', 'plain', { check: 18 }],
  ['01', 'GTIN', 'N14', 'plain', { check: 14 }],
  ['02', 'Contained GTIN', 'N14', 'plain', { check: 14 }],
  ['03', 'Made-to-order GTIN', 'N14', 'plain', { check: 14 }],
  ['10', 'Batch/lot', 'X..20'],
  ['11', 'Production date', 'N6', 'date'],
  ['12', 'Due date', 'N6', 'date'],
  ['13', 'Packaging date', 'N6', 'date'],
  ['15', 'Best before', 'N6', 'date'],
  ['16', 'Sell by', 'N6', 'date'],
  ['17', 'Expiry date', 'N6', 'date'],
  ['20', 'Variant', 'N2'],
  ['21', 'Serial number', 'X..20'],
  ['22', 'Consumer product variant', 'X..20'],
  ['235', 'Third-party serial', 'X..28'],
  ['240', 'Additional product ID', 'X..30'],
  ['241', 'Customer part number', 'X..30'],
  ['242', 'Made-to-order variant', 'N..6'],
  ['243', 'Packaging component', 'X..20'],
  ['250', 'Secondary serial', 'X..30'],
  ['251', 'Source entity', 'X..30'],
  ['253', 'Document type ID (GDTI)', 'N13+X..17', 'plain', { check: 13 }],
  ['254', 'GLN extension', 'X..20'],
  ['255', 'Coupon number (GCN)', 'N13+N..12', 'plain', { check: 13 }],
  ['30', 'Count', 'N..8'],
  ['37', 'Count of trade items', 'N..8'],
  ['400', 'Order number', 'X..30'],
  ['401', 'Consignment (GINC)', 'X..30'],
  ['402', 'Shipment (GSIN)', 'N17', 'plain', { check: 17 }],
  ['403', 'Routing code', 'X..30'],
  ['410', 'Ship to (GLN)', 'N13', 'plain', { check: 13 }],
  ['411', 'Bill to (GLN)', 'N13', 'plain', { check: 13 }],
  ['412', 'Purchased from (GLN)', 'N13', 'plain', { check: 13 }],
  ['413', 'Ship for (GLN)', 'N13', 'plain', { check: 13 }],
  ['414', 'Location (GLN)', 'N13', 'plain', { check: 13 }],
  ['415', 'Invoicing party (GLN)', 'N13', 'plain', { check: 13 }],
  ['416', 'Production location (GLN)', 'N13', 'plain', { check: 13 }],
  ['417', 'Party (GLN)', 'N13', 'plain', { check: 13 }],
  ['420', 'Ship-to postcode', 'X..20'],
  ['421', 'Ship-to postcode', 'N3+X..9'],
  ['422', 'Country of origin', 'N3'],
  ['423', 'Country of initial processing', 'N3+N..12'],
  ['424', 'Country of processing', 'N3'],
  ['425', 'Country of disassembly', 'N3+N..12'],
  ['426', 'Country of full processing', 'N3'],
  ['427', 'Origin subdivision', 'X..3'],
  ['4300', 'Ship-to company', 'X..35'],
  ['4301', 'Ship-to name', 'X..35'],
  ['4302', 'Ship-to address', 'X..70'],
  ['4303', 'Ship-to address 2', 'X..70'],
  ['4304', 'Ship-to suburb', 'X..70'],
  ['4305', 'Ship-to locality', 'X..70'],
  ['4306', 'Ship-to region', 'X..70'],
  ['4307', 'Ship-to country', 'X2'],
  ['4308', 'Ship-to phone', 'X..30'],
  ['4309', 'Ship-to location', 'N20'],
  ['4310', 'Return-to company', 'X..35'],
  ['4311', 'Return-to name', 'X..35'],
  ['4312', 'Return-to address', 'X..70'],
  ['4313', 'Return-to address 2', 'X..70'],
  ['4314', 'Return-to suburb', 'X..70'],
  ['4315', 'Return-to locality', 'X..70'],
  ['4316', 'Return-to region', 'X..70'],
  ['4317', 'Return-to country', 'X2'],
  ['4318', 'Return-to postcode', 'X..20'],
  ['4319', 'Return-to phone', 'X..30'],
  ['4320', 'Service', 'X..35'],
  ['4321', 'Dangerous goods', 'N1'],
  ['4322', 'Authority to leave', 'N1'],
  ['4323', 'Signature required', 'N1'],
  ['4324', 'Not before', 'N10', 'datetime'],
  ['4325', 'Not after', 'N10', 'datetime'],
  ['4326', 'Release date', 'N6', 'date'],
  ['7001', 'NATO stock number', 'N13'],
  ['7002', 'Meat cut (UN/ECE)', 'X..30'],
  ['7003', 'Expiry date and time', 'N10', 'datetime'],
  ['7004', 'Active potency', 'N..4'],
  ['7005', 'Catch area', 'X..12'],
  ['7006', 'First freeze date', 'N6', 'date'],
  ['7007', 'Harvest date', 'N..12'],
  ['7008', 'Aquatic species', 'X..3'],
  ['7009', 'Fishing gear', 'X..10'],
  ['7010', 'Production method', 'X..2'],
  ['7011', 'Test by date', 'N6+N..4'],
  ['7020', 'Refurbishment lot', 'X..20'],
  ['7021', 'Functional status', 'X..20'],
  ['7022', 'Revision status', 'X..20'],
  ['7023', 'Assembly (GIAI)', 'X..30'],
  ['7040', 'UIC with extension', 'X4'],
  ['710', 'National health number (DE)', 'X..20'],
  ['711', 'National health number (FR)', 'X..20'],
  ['712', 'National health number (ES)', 'X..20'],
  ['713', 'National health number (BR)', 'X..20'],
  ['714', 'National health number (PT)', 'X..20'],
  ['715', 'National health number (US)', 'X..20'],
  ['716', 'National health number (IT)', 'X..20'],
  ['7240', 'Protocol ID', 'X..20'],
  ['7241', 'AIDC media type', 'N2'],
  ['7242', 'Version control number', 'X..25'],
  ['7250', 'Date of birth', 'N8'],
  ['7251', 'Date and time of birth', 'N12'],
  ['7252', 'Biological sex', 'N1'],
  ['7253', 'Family name', 'X..40'],
  ['7254', 'Given name', 'X..40'],
  ['7255', 'Name suffix', 'X..10'],
  ['7256', 'Full name', 'X..90'],
  ['7258', 'Birth sequence', 'X3'],
  ['7259', 'Baby of', 'X..40'],
  ['8001', 'Roll dimensions', 'N14'],
  ['8002', 'Mobile phone ID', 'X..20'],
  ['8003', 'Returnable asset (GRAI)', 'N14+X..16'],
  ['8004', 'Individual asset (GIAI)', 'X..30'],
  ['8005', 'Price per unit', 'N6'],
  ['8006', 'Trade item component', 'N14+N2+N2', 'plain', { check: 14 }],
  ['8007', 'IBAN', 'X..34'],
  ['8008', 'Production date and time', 'N8+N..4'],
  ['8009', 'Sensor data', 'X..50'],
  ['8010', 'Component/part ID', 'Y..30'],
  ['8011', 'Component serial', 'N..12'],
  ['8012', 'Software version', 'X..20'],
  ['8013', 'Global model number', 'X..25'],
  ['8017', 'Service provider (GSRN)', 'N18', 'plain', { check: 18 }],
  ['8018', 'Service recipient (GSRN)', 'N18', 'plain', { check: 18 }],
  ['8019', 'Service relation instance', 'N..10'],
  ['8020', 'Payment slip reference', 'X..25'],
  ['8026', 'Contained component', 'N14+N2+N2', 'plain', { check: 14 }],
  ['8030', 'Digital signature', 'Z..90'],
  ['8110', 'Coupon code', 'X..70'],
  ['8111', 'Loyalty points', 'N4'],
  ['8112', 'Paperless coupon code', 'X..70'],
  ['8200', 'Product URL', 'X..70'],
  ['90', 'Internal', 'X..30'],
];

const MEASURES: [string, string, string?][] = [
  ['310', 'Net weight', 'kg'],
  ['311', 'Length', 'm'],
  ['312', 'Width', 'm'],
  ['313', 'Height', 'm'],
  ['314', 'Area', 'm²'],
  ['315', 'Net volume', 'l'],
  ['316', 'Net volume', 'm³'],
  ['320', 'Net weight', 'lb'],
  ['321', 'Length', 'in'],
  ['322', 'Length', 'ft'],
  ['323', 'Length', 'yd'],
  ['324', 'Width', 'in'],
  ['325', 'Width', 'ft'],
  ['326', 'Width', 'yd'],
  ['327', 'Height', 'in'],
  ['328', 'Height', 'ft'],
  ['329', 'Height', 'yd'],
  ['330', 'Gross weight', 'kg'],
  ['331', 'Length', 'm'],
  ['332', 'Width', 'm'],
  ['333', 'Height', 'm'],
  ['334', 'Area', 'm²'],
  ['335', 'Gross volume', 'l'],
  ['336', 'Gross volume', 'm³'],
  ['337', 'Weight per area', 'kg/m²'],
  ['340', 'Gross weight', 'lb'],
  ['341', 'Length', 'in'],
  ['342', 'Length', 'ft'],
  ['343', 'Length', 'yd'],
  ['344', 'Width', 'in'],
  ['345', 'Width', 'ft'],
  ['346', 'Width', 'yd'],
  ['347', 'Height', 'in'],
  ['348', 'Height', 'ft'],
  ['349', 'Height', 'yd'],
  ['350', 'Area', 'in²'],
  ['351', 'Area', 'ft²'],
  ['352', 'Area', 'yd²'],
  ['353', 'Area', 'in²'],
  ['354', 'Area', 'ft²'],
  ['355', 'Area', 'yd²'],
  ['356', 'Net weight', 'troy oz'],
  ['357', 'Net volume', 'oz'],
  ['360', 'Net volume', 'qt'],
  ['361', 'Net volume', 'gal'],
  ['362', 'Gross volume', 'qt'],
  ['363', 'Gross volume', 'gal'],
  ['364', 'Net volume', 'in³'],
  ['365', 'Net volume', 'ft³'],
  ['366', 'Net volume', 'yd³'],
  ['367', 'Gross volume', 'in³'],
  ['368', 'Gross volume', 'ft³'],
  ['369', 'Gross volume', 'yd³'],
];

const AMOUNTS: [string, string, string, AiKind][] = [
  ['390', 'Amount payable', 'N..15', 'decimal'],
  ['391', 'Amount payable', 'N3+N..15', 'currency-decimal'],
  ['392', 'Price', 'N..15', 'decimal'],
  ['393', 'Price', 'N3+N..15', 'currency-decimal'],
  ['394', 'Discount (%)', 'N4', 'decimal'],
  ['395', 'Price per unit', 'N6', 'decimal'],
];

function build(): Map<string, AiDef> {
  const map = new Map<string, AiDef>();
  const put = (ai: string, label: string, spec: string, kind: AiKind, extra: Partial<AiDef> = {}) =>
    map.set(ai, { ai, label, spec, kind, ...lengthsOf(spec), ...extra });
  for (const [ai, label, spec, kind = 'plain', extra] of ROWS) put(ai, label, spec, kind, extra);
  for (const [base, label, unit] of MEASURES) {
    for (let d = 0; d <= 9; d++) put(base + d, `${label} (${unit})`, 'N6', 'decimal', { unit });
  }
  for (const [base, label, spec, kind] of AMOUNTS) {
    for (let d = 0; d <= 9; d++) put(base + d, label, spec, kind);
  }
  for (let d = 0; d <= 9; d++) put('703' + d, 'Processor approval', 'N3+X..27', 'plain');
  for (let d = 0; d <= 9; d++) put('723' + d, 'Certification reference', 'X2+X..28', 'plain');
  for (let n = 91; n <= 99; n++) put(String(n), 'Company internal', 'X..90', 'plain');
  return map;
}

export const AI_TABLE: ReadonlyMap<string, AiDef> = build();

/** The AI at the start of `digits` (trying 2, 3 then 4 digits; GS1 AIs are prefix-free). */
export function matchAi(digits: string): AiDef | undefined {
  for (const n of [2, 3, 4]) {
    const def = AI_TABLE.get(digits.slice(0, n));
    if (def) return def;
  }
  return undefined;
}

/** ISO 4217 numeric → alphabetic, for the currencies most often seen on GS1 labels. */
export const CURRENCIES: Record<string, string> = {
  '036': 'AUD',
  '124': 'CAD',
  '156': 'CNY',
  '203': 'CZK',
  '208': 'DKK',
  '348': 'HUF',
  '356': 'INR',
  '392': 'JPY',
  '410': 'KRW',
  '554': 'NZD',
  '578': 'NOK',
  '643': 'RUB',
  '710': 'ZAR',
  '752': 'SEK',
  '756': 'CHF',
  '826': 'GBP',
  '840': 'USD',
  '949': 'TRY',
  '978': 'EUR',
  '985': 'PLN',
  '986': 'BRL',
};
