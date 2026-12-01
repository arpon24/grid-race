import type { VercelRequest, VercelResponse } from '@vercel/node';
import { randomInt, randomUUID } from 'node:crypto';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  createRoomState,
} from '../shared/game.js';
import {
  getClientIp,
  handleApiError,
  readJsonBody,
  requireMethod,
  sendJson,
} from './_lib/http.js';
import { enforceRateLimit } from './_lib/rate-limit.js';
import { createRoomIfAbsent } from './_lib/rooms.js';
import { parseName } from './_lib/validation.js';

function generateCode(): string {
  let code = '';
  for (let index = 0; index < CODE_LENGTH; index += 1) {
    code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (!requireMethod(req, res, 'POST')) {
    return;
  }

  try {
    const body = await readJsonBody(req);
    const name = parseName(body.name);
    await enforceRateLimit('create', getClientIp(req));

    const playerId = randomUUID();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const code = generateCode();
      const room = createRoomState({ code, playerId, name });
      if (await createRoomIfAbsent(room)) {
        sendJson(res, 201, { code, playerId, slot: 0 });
        return;
      }
    }

    throw new Error('Could not allocate a unique room code.');
  } catch (error) {
    handleApiError(res, error);
  }
}
