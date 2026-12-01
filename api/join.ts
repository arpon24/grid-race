import type { VercelRequest, VercelResponse } from '@vercel/node';
import { randomInt, randomUUID } from 'node:crypto';
import { joinRoom } from '../shared/game.js';
import {
  getClientIp,
  handleApiError,
  readJsonBody,
  requireMethod,
  sendJson,
} from './_lib/http.js';
import { enforceRateLimit } from './_lib/rate-limit.js';
import { mutateRoom } from './_lib/rooms.js';
import { parseCode, parseName } from './_lib/validation.js';

function secureRandom(): number {
  return randomInt(0, 2 ** 32) / 2 ** 32;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (!requireMethod(req, res, 'POST')) {
    return;
  }

  try {
    const body = await readJsonBody(req);
    const code = parseCode(body.code);
    const name = parseName(body.name);
    await enforceRateLimit('join', getClientIp(req));

    const playerId = randomUUID();
    const room = await mutateRoom(code, (current) =>
      joinRoom(current, playerId, name, secureRandom),
    );
    const player = room.players.find((entry) => entry.id === playerId);

    if (!player) {
      throw new Error('The joining player was not seated.');
    }

    sendJson(res, 200, { playerId, slot: player.slot });
  } catch (error) {
    handleApiError(res, error);
  }
}
