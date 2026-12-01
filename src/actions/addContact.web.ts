// Add for vCard and MECARD codes on the web: downloads a .vcf for the system to open.
import { vcfFile } from './contactRecord';
import { downloadText } from './download';
import type { ActionResult } from './types';

export async function addContact(text: string): Promise<ActionResult> {
  const file = vcfFile(text);
  if (!file) return { kind: 'unsupported' };
  downloadText(file.name, file.contents, 'text/vcard');
  return { kind: 'done' };
}
