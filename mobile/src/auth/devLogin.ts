import { ApiError, networkError } from '../api/errors';
import type { Problem } from '../api/errors';
import type { Tokens } from './tokenStore';

// Dev-only test login (not in openapi.json). Only require() this module from an `if (__DEV__)` branch.
export async function devLogin(email: string, name?: string): Promise<Tokens> {
  let res: Response;
  try {
    res = await fetch(`${process.env.EXPO_PUBLIC_API_URL ?? ''}/api/auth/dev`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name }),
    });
  } catch {
    throw networkError();
  }
  if (!res.ok) {
    const problem = (await res.json().catch(() => undefined)) as Problem | undefined;
    throw new ApiError({ kind: 'http', status: res.status, code: problem?.code ?? 'UNKNOWN', problem });
  }
  return (await res.json()) as Tokens;
}
