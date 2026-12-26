// src/landfall/form/diagnostics.ts
var REGISTRY = {
  "unexpected-character": "A character that is not part of the language.",
  "unterminated-string": "A string that is never closed.",
  "unknown-unit": "A number followed by a unit the language does not have.",
  "bad-number": "A number that cannot be read.",
  "bad-bearing": "A compass word that is not one of the 16, or a bad fraction.",
  "syntax-error": "The text does not fit the grammar here.",
  "not-yet": "A form of expression this version of the language does not have.",
  "no-scene": "The document ends without a final expression: nothing to show.",
  "unknown-name": "A name that is bound nowhere in scope.",
  "no-member": "A member (input, output or part) that the form does not have.",
  "dimension-mismatch": "Quantities of different dimensions combined.",
  "type-mismatch": "A value of the wrong type for where it is used.",
  "not-a-place": "A place literal that is a region (a span or a wildcard) where one place is wanted.",
  "bad-call": "A call of something that is not a function, or with the wrong arguments.",
  "bad-range": "A range whose ends differ in dimension or are out of order.",
  "bad-index": "An index that is not a whole number inside the list.",
  "unknown-input": "An override of a name the prototype does not accept.",
  "output-override": "An override written for an output, which is read-only.",
  "omit-unknown": "An omit of a part that is not inherited.",
  "duplicate-name": "Two declarations of one name in one block.",
  "not-a-form": "A body written after something that is not a form.",
  "no-self": "self written where there is no receiving form.",
  "unknown-type": "A type name the language does not have.",
  "unbound-input": "A required input that has no value.",
  cycle: "Members that depend on each other in a loop.",
  "not-lowerable": "A field expression the GPU cannot compute: only fields, summed, may stand where a field is wanted."
};
var WARNINGS = /* @__PURE__ */ new Set([]);
var DiagError = class extends Error {
  diag;
  constructor(d) {
    super(`${d.code}: ${d.message}`);
    this.diag = d;
  }
};
function diag(code, span, message, help) {
  if (!(code in REGISTRY)) throw new Error(`unregistered diagnostic code ${code}`);
  return { code, severity: WARNINGS.has(code) ? "warning" : "error", span, message, help };
}
function fail(code, span, message, help) {
  throw new DiagError(diag(code, span, message, help));
}
function formatDiagnostic(d) {
  return `${d.span.line}:${d.span.col} ${d.code}: ${d.message}
  ${d.help}`;
}

export {
  DiagError,
  diag,
  fail,
  formatDiagnostic
};
