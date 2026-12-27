// Arising's body, read once for the movement library's commands.
import fs from 'node:fs';
import { readBody } from '../../src/arising/body.ts';

const bytes = fs.readFileSync(new URL('../phylomorph-body/body.bin', import.meta.url));
export const body = readBody(Uint8Array.from(bytes).buffer);
