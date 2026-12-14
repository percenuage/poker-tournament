import { httpError } from './httpError.js';

// Each helper returns the parsed value or throws a 400 naming the field

export function requireString(value, field, maxLength = 255) {
  const text = String(value ?? '').trim();
  if (!text) throw httpError(400, `${field} is required`);
  if (text.length > maxLength) throw httpError(400, `${field} is too long (max ${maxLength})`);
  return text;
}

export function requireInt(value, field, { min = -Infinity, max = Infinity } = {}) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw httpError(400, `${field} must be an integer between ${min} and ${max}`);
  }
  return number;
}

export function requireNumber(value, field, { min = -Infinity } = {}) {
  const number = Number(value);
  if (value === '' || value === null || !Number.isFinite(number) || number < min) {
    throw httpError(400, `${field} must be a number >= ${min}`);
  }
  return number;
}

export function requireOneOf(value, field, allowed) {
  if (!allowed.includes(value)) throw httpError(400, `${field} must be one of: ${allowed.join(', ')}`);
  return value;
}

export function optionalInt(value, field, options) {
  return value === undefined || value === null || value === '' ? null : requireInt(value, field, options);
}
