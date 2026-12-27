import fs from 'node:fs';
import { readBody } from '../../src/arising/body.ts';

const bytes = fs.readFileSync(new URL('../phylomorph-body/body.bin', import.meta.url));
export const body = readBody(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
