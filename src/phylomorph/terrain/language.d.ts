export type Param = { n: string; label: string; def: number; min?: number; max?: number; step?: number; options?: string[]; polar?: string; m?: boolean };
export type Op = { op: string; group: string; name: string; seeded?: boolean; params: Param[]; [k: string]: unknown };
export const OPS: Record<string, Op>;
export const isRange: (x: unknown) => boolean;
export const stepParams: (st: { op: string }) => Param[];
