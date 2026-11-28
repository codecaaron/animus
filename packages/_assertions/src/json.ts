export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | JsonObject;

export interface JsonObject {
  [key: string]: JsonValue;
}

export function isJsonObject(value: JsonValue): value is JsonObject {
  return Object.prototype.toString.call(value) === '[object Object]';
}

export function isJsonString(value: JsonValue): value is string {
  return typeof value === 'string';
}

export function isJsonNumber(value: JsonValue): value is number {
  return typeof value === 'number';
}

export function isJsonBoolean(value: JsonValue): value is boolean {
  return typeof value === 'boolean';
}

export function parseJsonObject(bytes: string, boundary: string): JsonObject {
  const candidate: JsonValue = JSON.parse(bytes);
  if (!isJsonObject(candidate)) {
    throw new TypeError(`${boundary} must contain a JSON object`);
  }
  return candidate;
}
