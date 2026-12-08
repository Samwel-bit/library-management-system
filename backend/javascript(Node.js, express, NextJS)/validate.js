import { ApiError } from './errors.js';

export const bad = (message) => new ApiError(400, 'validation_error', message);
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidIsbn(isbn) {
  if (/^\d{13}$/.test(isbn)) {
    return [...isbn].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0) % 10 === 0;
  }
  if (/^\d{9}[\dX]$/.test(isbn)) {
    return [...isbn].reduce((s, d, i) => s + (d === 'X' ? 10 : Number(d)) * (10 - i), 0) % 11 === 0;
  }
  return false;
}

export function onlyFields(body, fields) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('A JSON object body is required');
  const extra = Object.keys(body).filter((k) => !fields.includes(k));
  if (extra.length) throw bad(`Unknown fields: ${extra.join(', ')}`);
  return body;
}

export function matches(value, pattern, name) {
  if (typeof value !== 'string' || !pattern.test(value)) throw bad(`Invalid ${name}`);
  return value;
}
