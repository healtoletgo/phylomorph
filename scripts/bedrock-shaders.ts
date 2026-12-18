import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function readIfPresent(path: string): Buffer | undefined {
  try {
    return readFileSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return undefined;
  }
}

export function writeIfChanged(path: string, contents: string | Buffer): void {
  const bytes = typeof contents === 'string' ? Buffer.from(contents) : contents;
  if (readIfPresent(path)?.equals(bytes)) return;
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, bytes);
    renameSync(temporary, path);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
}

const digest = (data: string | Buffer): string => createHash('sha256').update(data).digest('hex');
const HASH_LINE_BYTES = 65; // SHA-256 in hex followed by a newline

export function shaderTranslator(root: string, script: string) {
  const built = spawnSync('cargo', ['build', '--release', '-q', '-p', 'glsl2wgsl'], { cwd: root, stdio: 'inherit' });
  if (built.status !== 0)
    throw new Error(`${script}: cargo build of glsl2wgsl failed (exit ${built.status})`, { cause: built.error });
  const naga = join(root, 'target/release/glsl2wgsl');
  const binary = digest(readFileSync(naga));
  const cache = join(root, 'target/bedrock-shaders');
  mkdirSync(cache, { recursive: true });

  let hits = 0;
  let translated = 0;
  return {
    translate(name: string, glsl: string): string {
      const key = digest(`${binary}\n${glsl}`);
      // Keep the latest raw translation per shader so the callers' WGSL edits always run.
      const path = join(cache, `${name}.wgsl`);
      const cached = readIfPresent(path);
      if (cached?.subarray(0, HASH_LINE_BYTES).toString() === `${key}\n`) {
        const wgsl = cached.subarray(2 * HASH_LINE_BYTES);
        const checksum = cached.subarray(HASH_LINE_BYTES, 2 * HASH_LINE_BYTES).toString();
        if (wgsl.length > 0 && checksum === `${digest(wgsl)}\n`) {
          hits++;
          return wgsl.toString();
        }
      }
      const run = spawnSync(naga, [], { input: glsl, encoding: 'utf8', maxBuffer: 1 << 28 });
      if (run.status !== 0 || !run.stdout)
        throw new Error(`${script}: naga failed on ${name}:\n${run.stderr}`, { cause: run.error });
      writeIfChanged(path, `${key}\n${digest(run.stdout)}\n${run.stdout}`);
      translated++;
      return run.stdout;
    },
    summary(): string {
      return `${hits} shader cache hits, ${translated} translated`;
    },
  };
}
