'use strict';
const { gzipSync, gunzipSync } = require('node:zlib');
const { createHash } = require('node:crypto');
const PREFIX = 'tracker-backup:v1:';
const MAX_BYTES = 32 * 1024 * 1024;
function validate(json) {
  if (typeof json !== 'string' || Buffer.byteLength(json) > MAX_BYTES) throw new Error('Invalid backup size');
  const state = JSON.parse(json);
  if (!state || typeof state !== 'object' || Array.isArray(state) || !Array.isArray(state.problems) || (state.sessions !== undefined && !Array.isArray(state.sessions))) throw new Error('Invalid backup state');
  return state;
}
function encodeBackup(state) {
  const json = JSON.stringify(state); validate(json);
  const raw = Buffer.from(json);
  return `${PREFIX}${raw.length}:${createHash('sha256').update(raw).digest('hex')}:${gzipSync(raw).toString('base64')}`;
}
function decodeBackup(value) {
  if (typeof value !== 'string') throw new Error('Invalid backup');
  if (!value.startsWith('tracker-backup:')) return validate(value);
  if (value.length > MAX_BYTES * 2) throw new Error('Invalid backup encoding');
  const match = /^tracker-backup:v1:(0|[1-9][0-9]*):([a-f0-9]{64}):([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || Number(match[1]) > MAX_BYTES) throw new Error('Invalid backup encoding');
  const packed = Buffer.from(match[3], 'base64');
  if (packed.toString('base64') !== match[3]) throw new Error('Invalid backup encoding');
  const raw = gunzipSync(packed, { maxOutputLength: MAX_BYTES });
  if (raw.length !== Number(match[1]) || createHash('sha256').update(raw).digest('hex') !== match[2]) throw new Error('Backup integrity check failed');
  const json = new TextDecoder('utf-8', { fatal: true }).decode(raw);
  return validate(json);
}
module.exports = { encodeBackup, decodeBackup, MAX_BYTES };
