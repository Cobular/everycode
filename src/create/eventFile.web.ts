// The events in an .ics file, on the web. It is read in the browser and goes nowhere.
import { decodeImport, type EventChoice, fileEventChoices } from '@/core';

/** Null when the person cancels; empty when the file has no events. */
export async function pickEventFile(): Promise<EventChoice[] | null> {
  const file = await new Promise<File | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ics,text/calendar';
    input.style.display = 'none';
    const done = () => {
      input.remove();
      resolve(input.files?.[0] ?? null);
    };
    input.addEventListener('change', done);
    input.addEventListener('cancel', done);
    document.body.appendChild(input);
    input.click();
  });
  return file && fileEventChoices(decodeImport(new Uint8Array(await file.arrayBuffer())));
}
