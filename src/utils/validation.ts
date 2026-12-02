export const MAX_INT = 2147483647; // Postgres INTEGER upper bound
export const MAX_PRICE = 99999999.99; // NUMERIC(10,2) upper bound

export const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

export const isEmail = (value: unknown): value is string =>
  typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const toNumber = (value: unknown): number => {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
};

export const isPositiveInt = (value: unknown): boolean => {
  const n = toNumber(value);
  return Number.isInteger(n) && n > 0 && n <= MAX_INT;
};

export const isNonNegativeInt = (value: unknown): boolean => {
  const n = toNumber(value);
  return Number.isInteger(n) && n >= 0;
};

export const isNonNegativeNumber = (value: unknown): boolean => {
  const n = toNumber(value);
  return Number.isFinite(n) && n >= 0 && n <= MAX_PRICE;
};

export const isValidDate = (value: unknown): boolean => {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (typeof value === "string" && value.trim() !== "") {
    return !Number.isNaN(Date.parse(value));
  }
  return false;
};

export const parseId = (raw: unknown): number | null => {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= MAX_INT ? n : null;
};