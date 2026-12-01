import type { VercelRequest, VercelResponse } from '@vercel/node';
import { randomInt } from 'node:crypto';
import { requestRematch, toPublicState } from '../shared/game.js';
import {
  handleApiError,
  readJsonBody,
  requireMethod,
  sendJson,
} from './_lib/http.js';
import { enforceRateLimit } from './_lib/rate-limit.js';
import { mutateRoom } from './_lib/rooms.js';
import { parseCode, parsePlayerId } from './_lib/validation.js';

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
    const playerId = parsePlayerId(body.playerId);
    await enforceRateLimit('rematch', playerId);

    const room = await mutateRoom(
      code,
      (current) => {
        const next = requestRematch(current, playerId, secureRandom);
        return next === current ? null : next;
      },
      { actorId: playerId, requireActor: true },
    );

    sendJson(res, 200, toPublicState(room));
  } catch (error) {
    handleApiError(res, error);
  }
}
