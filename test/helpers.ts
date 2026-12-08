import request from 'supertest';
import { createApp } from '../src/app.js';

export const app = createApp();

let counter = 0;

/** Registers a new user and returns a cookie-keeping agent plus an access token. */
export async function signUp(overrides: { email?: string; password?: string } = {}) {
  const agent = request.agent(app);
  const email = overrides.email ?? `user${++counter}@example.com`;
  const password = overrides.password ?? 'password123';
  const res = await agent.post('/api/auth/register').send({ email, password, name: 'Test' }).expect(201);
  const token: string = res.body.accessToken;
  return { agent, token, email, password, auth: { Authorization: `Bearer ${token}` } };
}

export async function createForm(auth: Record<string, string>, body: Record<string, unknown> = { name: 'Contact' }) {
  const res = await request(app).post('/api/forms').set(auth).send(body).expect(201);
  return res.body.form as { hashid: string; notifyEmail: string };
}
