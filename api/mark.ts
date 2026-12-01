import type { VercelRequest, VercelResponse } from '@vercel/node';
import { applyMark, toPublicState } from '../shared/game.js';
import {
  handleApiError,
  readJsonBody,
  requireMethod,
  sendJson,
} from './_lib/http.js';
import { enforceRateLimit } from './_lib/rate-limit.js';
import { mutateRoom } from './_lib/rooms.js';
import { parseCode, parseIndex, parsePlayerId } from './_lib/validation.js';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (!requireMethod(req, res, 'POST')) {
    return;
  }

  try {
    const body = await readJsonBody(req);
    const code = parseCode(body.code);
    const playerId = parsePlayerId(body.playerId);
    const index = parseIndex(body.index);
    await enforceRateLimit('mark', playerId);

    const room = await mutateRoom(code, (current) => applyMark(current, playerId, index), {
      actorId: playerId,
      requireActor: true,
    });

    sendJson(res, 200, toPublicState(room));
  } catch (error) {
    handleApiError(res, error);
  }
}
