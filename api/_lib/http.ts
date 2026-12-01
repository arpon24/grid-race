import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GameError, type GameErrorCode } from '../../shared/game.js';

export class ApiError extends Error {
  readonly status: number;
  readonly headers: Record<string, string>;

  constructor(status: number, message: string, headers: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.headers = headers;
  }
}

const GAME_ERROR_STATUS: Record<GameErrorCode, number> = {
  ROOM_FULL: 409,
  NOT_IN_ROOM: 403,
  ALREADY_IN_ROOM: 409,
  NOT_PLAYING: 409,
  INVALID_INDEX: 400,
  SQUARE_ALREADY_MARKED: 409,
  NO_MARKS_LEFT: 409,
  NOT_OVER: 409,
  PLAYERS_REQUIRED: 409,
  DECK_EXHAUSTED: 409,
};

export function sendJson(res: VercelResponse, status: number, body: unknown): void {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(status).json(body);
}

export function sendError(
  res: VercelResponse,
  status: number,
  message: string,
  headers: Record<string, string> = {},
): void {
  for (const [name, value] of Object.entries(headers)) {
    res.setHeader(name, value);
  }
  sendJson(res, status, { error: message });
}

export function requireMethod(
  req: VercelRequest,
  res: VercelResponse,
  method: 'GET' | 'POST',
): boolean {
  if (req.method === method) {
    return true;
  }
  sendError(res, 405, 'Method not allowed.', { Allow: method });
  return false;
}

export function handleApiError(res: VercelResponse, error: unknown): void {
  if (res.headersSent) {
    return;
  }

  if (error instanceof ApiError) {
    sendError(res, error.status, error.message, error.headers);
    return;
  }

  if (error instanceof GameError) {
    sendError(res, GAME_ERROR_STATUS[error.code] ?? 409, error.message);
    return;
  }

  console.error('Unhandled API error', error);
  sendError(res, 500, 'Something went wrong. Try again.');
}

export async function readJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  let raw: unknown = req.body;

  if (raw === undefined || raw === null) {
    return {};
  }

  if (Buffer.isBuffer(raw)) {
    raw = raw.toString('utf8');
  }

  if (typeof raw === 'string') {
    if (raw.trim() === '') {
      return {};
    }
    try {
      raw = JSON.parse(raw);
    } catch {
      throw new ApiError(400, 'Send a valid JSON body.');
    }
  }

  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ApiError(400, 'Send a JSON object.');
  }

  return raw as Record<string, unknown>;
}

export function singleQueryValue(value: string | string[] | undefined): unknown {
  return Array.isArray(value) ? value[0] : value;
}

export function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  const forwardedValue = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (forwardedValue) {
    const first = forwardedValue.split(',')[0]?.trim();
    if (first) {
      return first;
    }
  }

  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim() !== '') {
    return realIp.trim();
  }

  return req.socket?.remoteAddress ?? 'unknown';
}
