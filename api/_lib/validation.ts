import { CODE_LENGTH, MAX_NAME_LENGTH, VALID_CODE_PATTERN } from '../../shared/game.js';
import { ApiError } from './http.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseCode(value: unknown): string {
  if (typeof value !== 'string') {
    throw new ApiError(400, 'Enter a room code.');
  }
  const code = value.trim().toUpperCase();
  if (code.length !== CODE_LENGTH || !VALID_CODE_PATTERN.test(code)) {
    throw new ApiError(400, 'Room codes are four letters. Check the code and try again.');
  }
  return code;
}

export function parsePlayerId(value: unknown): string {
  if (typeof value !== 'string') {
    throw new ApiError(400, 'Player identity is missing.');
  }
  const playerId = value.trim().toLowerCase();
  if (!UUID_PATTERN.test(playerId)) {
    throw new ApiError(400, 'Player identity is not valid.');
  }
  return playerId;
}

export function parseName(value: unknown): string {
  if (typeof value !== 'string') {
    throw new ApiError(400, 'Enter your name.');
  }
  if (value.length > 200) {
    throw new ApiError(400, `Names can be at most ${MAX_NAME_LENGTH} characters.`);
  }

  const withoutTags = value.replace(/<[^>]*>/g, ' ');
  const cleaned = withoutTags
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned === '') {
    throw new ApiError(400, 'Enter your name.');
  }
  if (Array.from(cleaned).length > MAX_NAME_LENGTH) {
    throw new ApiError(400, `Names can be at most ${MAX_NAME_LENGTH} characters.`);
  }
  return cleaned;
}

export function parseIndex(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 99) {
    throw new ApiError(400, 'Choose a square from 1 to 100.');
  }
  return value;
}

export function parseGrace(value: unknown): boolean {
  if (value === undefined) {
    return false;
  }
  if (typeof value !== 'boolean') {
    throw new ApiError(400, 'The leave request is not valid.');
  }
  return value;
}
