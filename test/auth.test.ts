import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { outbox } from '../src/lib/mailer.js';
import { app, signUp } from './helpers.js';

describe('auth', () => {
  it('registers, returns a token and sets an httpOnly refresh cookie', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'New@Example.com', password: 'password123' })
      .expect(201);
    expect(res.body.user).toMatchObject({ email: 'new@example.com', name: null });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.headers['set-cookie']?.[0]).toMatch(/fd_rt=.+HttpOnly/);
  });

  it('rejects duplicate emails and invalid input', async () => {
    const { email } = await signUp();
    await request(app).post('/api/auth/register').send({ email, password: 'password123' }).expect(409);
    const bad = await request(app).post('/api/auth/register').send({ email: 'nope', password: 'short' }).expect(422);
    expect(bad.body.error).toBe('A valid email is required');
    expect(bad.body.details).toHaveProperty('password');
  });

  it('logs in with the right password only', async () => {
    const { email, password } = await signUp();
    await request(app).post('/api/auth/login').send({ email, password: 'wrong-password' }).expect(401);
    await request(app).post('/api/auth/login').send({ email: 'missing@example.com', password }).expect(401);
    const res = await request(app).post('/api/auth/login').send({ email, password }).expect(200);
    expect(res.body.user.email).toBe(email);
  });

  it('protects /me', async () => {
    await request(app).get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set('Authorization', 'Bearer garbage').expect(401);
    const { auth, email } = await signUp();
    const res = await request(app).get('/api/auth/me').set(auth).expect(200);
    expect(res.body.user.email).toBe(email);
  });

  it('rotates refresh tokens and rejects reuse', async () => {
    const { agent } = await signUp();
    const first = await agent.post('/api/auth/refresh').expect(200);
    const oldCookie = first.headers['set-cookie']![0]!.split(';')[0]!;
    await agent.post('/api/auth/refresh').expect(200);
    // The token from the first refresh was replaced by the second one.
    await request(app).post('/api/auth/refresh').set('Cookie', oldCookie).expect(401);
  });

  it('logout revokes the refresh token', async () => {
    const { agent } = await signUp();
    const cookie = (await agent.post('/api/auth/refresh')).headers['set-cookie']![0]!.split(';')[0]!;
    await request(app).post('/api/auth/logout').set('Cookie', cookie).expect(204);
    await request(app).post('/api/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('resets a password by email link and signs out other sessions', async () => {
    const { agent, email } = await signUp();
    outbox.length = 0;

    await request(app).post('/api/auth/forgot-password').send({ email: 'unknown@example.com' }).expect(204);
    await request(app).post('/api/auth/forgot-password').send({ email }).expect(204);
    await vi.waitFor(() => expect(outbox).toHaveLength(1));

    const link = outbox[0]!.text.match(/https?:\/\/\S+reset-password\?token=\S+/)![0];
    const token = new URL(link).searchParams.get('token')!;

    await request(app).post('/api/auth/reset-password').send({ token, password: 'short' }).expect(422);
    await request(app).post('/api/auth/reset-password').send({ token, password: 'new-password-1' }).expect(204);
    await request(app).post('/api/auth/reset-password').send({ token, password: 'new-password-2' }).expect(422);

    await agent.post('/api/auth/refresh').expect(401);
    await request(app).post('/api/auth/login').send({ email, password: 'new-password-1' }).expect(200);
  });

  it('changes password and profile', async () => {
    const { auth, email, password } = await signUp();
    await request(app).post('/api/auth/change-password').set(auth).send({ currentPassword: 'nope', newPassword: 'x'.repeat(8) }).expect(422);
    await request(app).post('/api/auth/change-password').set(auth).send({ currentPassword: password, newPassword: 'changed-pass' }).expect(200);
    await request(app).post('/api/auth/login').send({ email, password: 'changed-pass' }).expect(200);

    const res = await request(app).patch('/api/auth/me').set(auth).send({ name: '  Ada  ' }).expect(200);
    expect(res.body.user.name).toBe('Ada');
  });
});
