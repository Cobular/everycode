// A contact from a .vcf file: chosen, or dragged in from Contacts or Outlook. It stays in the
// browser.
import { contactFileText } from './contactFileText';

const read = async (file: File) => contactFileText(new Uint8Array(await file.arrayBuffer()));

/** The file's vCard, or null when they cancel. Rejects when it holds no contact. */
export function pickContactFile(): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.vcf,.vcard,text/vcard,text/x-vcard';
    input.style.display = 'none';
    const done = (file: File | undefined) => {
      input.remove();
      resolve(file ? read(file) : null);
    };
    input.addEventListener('change', () => done(input.files?.[0]));
    input.addEventListener('cancel', () => done(undefined));
    document.body.appendChild(input);
    input.click();
  });
}

/** Calls back with each file dropped on the page until the returned function is called. */
export function onContactFileDropped(listener: (vcard: Promise<string>) => void): () => void {
  const carriesFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files') ?? false;
  const over = (e: DragEvent) => {
    if (!carriesFiles(e)) return;
    e.preventDefault(); // Allows the drop.
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  };
  const drop = (e: DragEvent) => {
    if (!carriesFiles(e)) return;
    e.preventDefault();
    const file = e.dataTransfer?.files[0];
    if (file) listener(read(file));
  };
  window.addEventListener('dragover', over);
  window.addEventListener('drop', drop);
  return () => {
    window.removeEventListener('dragover', over);
    window.removeEventListener('drop', drop);
  };
}
