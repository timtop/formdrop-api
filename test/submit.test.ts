import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { outbox } from '../src/lib/mailer.js';
import { app, createForm, signUp } from './helpers.js';

async function setup(settings: Record<string, unknown> = {}) {
  const { auth } = await signUp();
  const form = await createForm(auth);
  if (Object.keys(settings).length) await request(app).patch(`/api/forms/${form.hashid}`).set(auth).send(settings).expect(200);
  const submissions = async (spam = false) =>
    (await request(app).get(`/api/forms/${form.hashid}/submissions?spam=${spam ? 1 : 0}`).set(auth)).body;
  return { ...form, auth, submissions };
}

describe('POST /f/:hashid', () => {
  it('accepts JSON and emails the owner with Reply-To', async () => {
    const form = await setup();
    outbox.length = 0;
    const res = await request(app)
      .post(`/f/${form.hashid}`)
      .set('Origin', 'https://site.example')
      .send({ email: 'jane@example.com', message: 'Hi <b>there</b>', _subject: 'Hello' })
      .expect(200);
    expect(res.body).toEqual({ ok: true, id: expect.any(Number), next: null });
    expect(res.headers['access-control-allow-origin']).toBe('https://site.example');

    await vi.waitFor(() => expect(outbox).toHaveLength(1));
    expect(outbox[0]).toMatchObject({ to: form.notifyEmail, subject: 'Hello', replyTo: 'jane@example.com' });
    expect(outbox[0]!.html).toContain('Hi &lt;b&gt;there&lt;/b&gt;');

    const { items } = await form.submissions();
    expect(items[0].data).toEqual({ email: 'jane@example.com', message: 'Hi <b>there</b>' });
  });

  it('redirects browser posts to /thanks or _next', async () => {
    const form = await setup();
    const thanks = await request(app)
      .post(`/f/${form.hashid}`)
      .set('Referer', 'https://site.example/contact')
      .type('form')
      .send('message=hello')
      .expect(303);
    expect(thanks.headers.location).toBe('http://app.test/thanks?back=https%3A%2F%2Fsite.example%2Fcontact');

    const next = await request(app).post(`/f/${form.hashid}`).type('form').send('message=hi&_next=https://site.example/done').expect(303);
    expect(next.headers.location).toBe('https://site.example/done');

    const unsafe = await request(app).post(`/f/${form.hashid}`).type('form').send('message=hi&_next=javascript:alert(1)').expect(303);
    expect(unsafe.headers.location).toMatch(/^http:\/\/app\.test\/thanks/);
  });

  it('files honeypot hits as spam but answers like a success', async () => {
    const form = await setup();
    outbox.length = 0;
    const res = await request(app).post(`/f/${form.hashid}`).set('Accept', 'application/json').type('form').send('message=buy&_gotcha=x').expect(200);
    expect(res.body.ok).toBe(true);
    expect((await form.submissions(true)).total).toBe(1);
    expect((await form.submissions()).total).toBe(0);
    expect(outbox).toHaveLength(0);
  });

  it('rejects empty, unknown, disabled and wrong-domain submissions', async () => {
    const form = await setup();
    const json = { Accept: 'application/json' };
    expect((await request(app).post(`/f/${form.hashid}`).set(json).send({ _gotcha: '' }).expect(422)).body.error).toBe('Submission is empty');
    await request(app).post('/f/doesnotexist').set(json).send({ a: 1 }).expect(404);

    const restricted = await setup({ allowedDomain: 'example.com' });
    await request(app).post(`/f/${restricted.hashid}`).set(json).set('Origin', 'https://evil.test').send({ a: 1 }).expect(403);
    await request(app).post(`/f/${restricted.hashid}`).set(json).send({ a: 1 }).expect(403);
    await request(app).post(`/f/${restricted.hashid}`).set(json).set('Origin', 'https://www.example.com').send({ a: 1 }).expect(200);

    const disabled = await setup({ disabled: true });
    await request(app).post(`/f/${disabled.hashid}`).set(json).send({ a: 1 }).expect(403);

    const browser = await request(app).post(`/f/${disabled.hashid}`).type('form').send('a=1').expect(303);
    expect(browser.headers.location).toMatch(/\/thanks\?error=/);
  });

  it('returns a JSON error for malformed JSON', async () => {
    const form = await setup();
    await request(app).post(`/f/${form.hashid}`).set('Content-Type', 'application/json').send('{bad').expect(400);
  });

  it('rate limits per IP and form', async () => {
    const form = await setup();
    for (let i = 0; i < 20; i++) await request(app).post(`/f/${form.hashid}`).send({ i }).expect(200);
    const res = await request(app).post(`/f/${form.hashid}`).send({ i: 21 }).expect(429);
    expect(res.body.error).toMatch(/Too many/);
  });
});

describe('health', () => {
  it('responds on /health and /ready', async () => {
    await request(app).get('/health').expect(200, { ok: true });
    await request(app).get('/ready').expect(200, { ok: true });
    await request(app).get('/nope').expect(404);
  });
});
