import type { PublicState, Slot } from '../../shared/game';

export class ApiClientError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
  }
}

type CreateResponse = {
  code: string;
  playerId: string;
  slot: Slot;
};

type JoinResponse = {
  playerId: string;
  slot: Slot;
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiClientError(0, 'Could not reach the server. Check your connection and try again.');
  }

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const message =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof (payload as { error: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : 'Something went wrong. Try again.';
    throw new ApiClientError(response.status, message);
  }

  return payload as T;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function createRoom(name: string): Promise<CreateResponse> {
  return postJson<CreateResponse>('/api/create', { name });
}

export function joinRoom(code: string, name: string): Promise<JoinResponse> {
  return postJson<JoinResponse>('/api/join', { code, name });
}

export function getState(code: string, playerId: string): Promise<PublicState> {
  const query = new URLSearchParams({ code, playerId });
  return request<PublicState>(`/api/state?${query.toString()}`, {
    method: 'GET',
    cache: 'no-store',
  });
}

export function markSquare(code: string, playerId: string, index: number): Promise<PublicState> {
  return postJson<PublicState>('/api/mark', { code, playerId, index });
}

export function requestRematch(code: string, playerId: string): Promise<PublicState> {
  return postJson<PublicState>('/api/rematch', { code, playerId });
}

export async function leaveRoom(code: string, playerId: string): Promise<void> {
  await postJson<{ ok: boolean }>('/api/leave', { code, playerId });
}

export function sendLeaveBeacon(code: string, playerId: string): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') {
    return false;
  }

  try {
    const body = new Blob([JSON.stringify({ code, playerId, grace: true })], {
      type: 'application/json',
    });
    return navigator.sendBeacon('/api/leave', body);
  } catch {
    return false;
  }
}
