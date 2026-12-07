import type { TFunction } from 'i18next';

import { roomLabel } from '@/stays/roomLabel';

import type { components } from './schema';

export type Problem = components['schemas']['Problem'];

type ApiErrorInit =
  | { kind: 'http'; status: number; code: string; problem?: Problem }
  | { kind: 'network'; code: 'NETWORK' };

export class ApiError extends Error {
  kind: 'http' | 'network';
  status?: number;
  code: string;
  problem?: Problem;

  constructor(init: ApiErrorInit) {
    super(init.code);
    this.name = 'ApiError';
    this.kind = init.kind;
    this.code = init.code;
    if (init.kind === 'http') {
      this.status = init.status;
      this.problem = init.problem;
    }
  }
}

export function networkError(): ApiError {
  return new ApiError({ kind: 'network', code: 'NETWORK' });
}

function asProblem(value: unknown): Problem | undefined {
  if (value && typeof value === 'object' && typeof (value as { code?: unknown }).code === 'string') {
    return value as Problem;
  }
  return undefined;
}

/** Turns an openapi-fetch result into its data, or throws an ApiError. */
export function unwrap<T>(r: { data?: T; error?: unknown; response: Response }): T {
  if (r.error !== undefined || !r.response.ok) {
    const problem = asProblem(r.error);
    throw new ApiError({
      kind: 'http',
      status: r.response.status,
      code: problem?.code ?? 'UNKNOWN',
      problem,
    });
  }
  return r.data as T;
}

export function errorMessage(e: unknown, t: TFunction): string {
  if (e instanceof ApiError) {
    const names = (e.problem?.names ?? []).map(roomLabel).join(', ');
    const message = t(`errors.${e.code}`, { names, defaultValue: '' });
    if (message) return message;
  }
  return t('errors.UNKNOWN');
}
