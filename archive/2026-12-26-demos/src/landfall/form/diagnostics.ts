// The one registry of diagnostic codes. An expected error (the author's mistake) is a
// Diagnostic record: never thrown to the caller, always shown with a span and what to write.
// Unexpected errors (bugs) are ordinary exceptions and are not in this file.

export interface Span {
  start: number;
  end: number;
  line: number;
  col: number;
}

export const REGISTRY = {
  'unexpected-character': 'A character that is not part of the language.',
  'unterminated-string': 'A string that is never closed.',
  'unknown-unit': 'A number followed by a unit the language does not have.',
  'bad-number': 'A number that cannot be read.',
  'bad-bearing': 'A compass word that is not one of the 16, or a bad fraction.',
  'syntax-error': 'The text does not fit the grammar here.',
  'not-yet': 'A form of expression this version of the language does not have.',
  'no-scene': 'The document ends without a final expression: nothing to show.',
  'unknown-name': 'A name that is bound nowhere in scope.',
  'no-member': 'A member (input, output or part) that the form does not have.',
  'dimension-mismatch': 'Quantities of different dimensions combined.',
  'type-mismatch': 'A value of the wrong type for where it is used.',
  'not-a-place': 'A place literal that is a region (a span or a wildcard) where one place is wanted.',
  'bad-call': 'A call of something that is not a function, or with the wrong arguments.',
  'bad-range': 'A range whose ends differ in dimension or are out of order.',
  'bad-index': 'An index that is not a whole number inside the list.',
  'unknown-input': 'An override of a name the prototype does not accept.',
  'output-override': 'An override written for an output, which is read-only.',
  'omit-unknown': 'An omit of a part that is not inherited.',
  'duplicate-name': 'Two declarations of one name in one block.',
  'not-a-form': 'A body written after something that is not a form.',
  'no-self': 'self written where there is no receiving form.',
  'unknown-type': 'A type name the language does not have.',
  'unbound-input': 'A required input that has no value.',
  cycle: 'Members that depend on each other in a loop.',
  'not-lowerable': 'A field expression the GPU cannot compute: only fields, summed, may stand where a field is wanted.',
} as const;
/** codes that warn: the scene is still checked and shown */
const WARNINGS: ReadonlySet<DiagCode> = new Set([]);

export type DiagCode = keyof typeof REGISTRY;

export interface Diagnostic {
  code: DiagCode;
  severity: 'error' | 'warning';
  span: Span;
  message: string;
  help: string;
}

export class DiagError extends Error {
  diag: Diagnostic;
  constructor(d: Diagnostic) {
    super(`${d.code}: ${d.message}`);
    this.diag = d;
  }
}

export function diag(code: DiagCode, span: Span, message: string, help: string): Diagnostic {
  if (!(code in REGISTRY)) throw new Error(`unregistered diagnostic code ${code}`);
  return { code, severity: WARNINGS.has(code) ? 'warning' : 'error', span, message, help };
}

export function fail(code: DiagCode, span: Span, message: string, help: string): never {
  throw new DiagError(diag(code, span, message, help));
}

export function formatDiagnostic(d: Diagnostic): string {
  return `${d.span.line}:${d.span.col} ${d.code}: ${d.message}\n  ${d.help}`;
}

// Nearest known name, for "did you mean".
export function nearest(name: string, known: Iterable<string>): string | null {
  let best: string | null = null;
  let bestD = 3;
  for (const k of known) {
    const d = editDistance(name, k);
    if (d < bestD) {
      bestD = d;
      best = k;
    }
  }
  return best;
}

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  let prev: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        (prev[j] ?? 0) + 1,
        (cur[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[n] ?? 0;
}
