import type { Context } from 'hono';
import type { AppEnv } from './env';

export async function formData(c: Context<AppEnv>) {
  try {
    return await c.req.formData();
  } catch {
    return new FormData();
  }
}

export const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '';
};

export const fail = (c: Context<AppEnv>, error: string, status: 400 | 401 | 403 | 404 | 409 | 413 | 429 = 400) =>
  c.json({ error }, status);

export const idParam = (c: Context<AppEnv>) => {
  const raw = c.req.param('id') ?? '';
  return /^\d{1,12}$/.test(raw) ? Number(raw) : 0;
};
