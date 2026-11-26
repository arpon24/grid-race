import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  handleApiError,
  requireMethod,
  sendJson,
  singleQueryValue,
} from './_lib/http';
import { enforceRateLimit } from './_lib/rate-limit';
import { getRoomForPlayer } from './_lib/rooms';
import { parseCode, parsePlayerId } from './_lib/validation';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (!requireMethod(req, res, 'GET')) {
    return;
  }

  try {
    const code = parseCode(singleQueryValue(req.query.code));
    const playerId = parsePlayerId(singleQueryValue(req.query.playerId));
    await enforceRateLimit('state', playerId);

    const state = await getRoomForPlayer(code, playerId);
    sendJson(res, 200, state);
  } catch (error) {
    handleApiError(res, error);
  }
}
