import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  handleApiError,
  readJsonBody,
  requireMethod,
  sendJson,
} from './_lib/http';
import { enforceRateLimit } from './_lib/rate-limit';
import { leaveRoom, markAway } from './_lib/rooms';
import { parseCode, parseGrace, parsePlayerId } from './_lib/validation';

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (!requireMethod(req, res, 'POST')) {
    return;
  }

  try {
    const body = await readJsonBody(req);
    const code = parseCode(body.code);
    const playerId = parsePlayerId(body.playerId);
    const grace = parseGrace(body.grace);
    await enforceRateLimit('leave', playerId);

    if (grace) {
      await markAway(code, playerId);
    } else {
      await leaveRoom(code, playerId);
    }

    sendJson(res, 200, { ok: true });
  } catch (error) {
    handleApiError(res, error);
  }
}
