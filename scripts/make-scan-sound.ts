// Writes assets/sounds/scan.wav, the short tick played on each new code when Settings →
// "Sound on scan" is on: 70 ms of a 1.8 kHz tone with a fast decay, 16-bit mono PCM.
//   bun scripts/make-scan-sound.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const RATE = 44_100;
const SECONDS = 0.07;
const FREQ = 1_800;

const samples = Math.round(RATE * SECONDS);
const data = Buffer.alloc(samples * 2);
for (let i = 0; i < samples; i++) {
  const t = i / RATE;
  const attack = Math.min(1, i / (RATE * 0.002));
  const envelope = attack * Math.exp(-t / 0.018);
  const value = Math.sin(2 * Math.PI * FREQ * t) * envelope * 0.6;
  data.writeInt16LE(Math.round(value * 32767), i * 2);
}

const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + data.length, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(1, 22); // mono
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(data.length, 40);

const out = join(import.meta.dirname, '..', 'assets', 'sounds', 'scan.wav');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.concat([header, data]));
console.log(`wrote ${out}`);
