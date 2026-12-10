export type Param = {
  n: string;
  label: string;
  def: number;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  polar?: string;
  m?: boolean;
};
export type Op = {
  op: string;
  group: string;
  name: string;
  help: string;
  by?: string;
  link?: string;
  multi?: boolean;
  seeded?: boolean;
  defaultWith?: unknown[];
  params: Param[];
  [k: string]: unknown;
};
export const GROUP_NAMES: Record<string, string>;
export const landName: (list: unknown[]) => string;
export const OPS: Record<string, Op>;
export const isRange: (x: unknown) => boolean;
export const stepParams: (st: { op: string }) => Param[];
