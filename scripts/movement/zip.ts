// The files in a zip that breaks off, as one of the sources' does: each is found by its own header, as the list at the end is gone.
import { crc32, inflateRawSync } from 'node:zlib';

const HEADER = Buffer.from('PK\x03\x04', 'latin1');
/** Every whole file in it, by name, and the name of the one that it breaks off in. */
export function wholeIn(zip: Buffer): { files: Map<string, Buffer>; broken: string | null } {
  const files = new Map<string, Buffer>();
  for (let at = zip.indexOf(HEADER); at >= 0; ) {
    const [method, named, more] = [zip.readUInt16LE(at + 8), zip.readUInt16LE(at + 26), zip.readUInt16LE(at + 28)];
    const name = zip.toString('utf8', at + 30, at + 30 + named);
    const from = at + 30 + named + more;
    if (method === 0) {
      // (a folder)
      if (!name.endsWith('/')) throw new Error(`${name} is stored in the zip as it is, which this does not read.`);
      at = zip.indexOf(HEADER, from);
      continue;
    }
    if (method !== 8) throw new Error(`${name} is packed in the zip by way ${method}, and this reads 8.`);
    let read: { buffer: Buffer; engine: { bytesWritten: number } };
    try {
      read = inflateRawSync(zip.subarray(from), { info: true }) as unknown as typeof read;
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (code === 'Z_BUF_ERROR') return { files, broken: name };
      throw new Error(`${name} in the zip cannot be unpacked: ${(error as Error).message}`, { cause: error });
    }
    const end = from + read.engine.bytesWritten;
    // (its sum comes after it)
    if (zip.readUInt32LE(end + 4) !== crc32(read.buffer)) throw new Error(`${name} in the zip is not what was packed.`);
    files.set(name, read.buffer);
    at = zip.indexOf(HEADER, end);
  }
  return { files, broken: null };
}
