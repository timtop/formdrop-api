import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app, createForm, signUp } from './helpers.js';

describe('forms API', () => {
  it('creates, lists, updates and deletes forms', async () => {
    const { auth, email } = await signUp();
    const form = await createForm(auth);
    expect(form.hashid).toMatch(/^[a-z0-9]{8}$/);
    expect(form.notifyEmail).toBe(email);

    const list = await request(app).get('/api/forms').set(auth).expect(200);
    expect(list.body.forms).toHaveLength(1);

    const updated = await request(app)
      .patch(`/api/forms/${form.hashid}`)
      .set(auth)
      .send({ name: 'Renamed', allowedDomain: 'https://Example.com/contact', redirectUrl: '', honeypotEnabled: false })
      .expect(200);
    expect(updated.body.form).toMatchObject({ name: 'Renamed', allowedDomain: 'example.com', redirectUrl: null, honeypotEnabled: false });

    await request(app).delete(`/api/forms/${form.hashid}`).set(auth).expect(204);
    await request(app).get(`/api/forms/${form.hashid}`).set(auth).expect(404);
  });

  it('validates updates', async () => {
    const { auth } = await signUp();
    const { hashid } = await createForm(auth);
    const cases = [
      [{ name: '' }, 'Form name is required'],
      [{ redirectUrl: 'javascript:alert(1)' }, 'Redirect URL must be an http(s) URL'],
      [{ notifyEmail: 'not-an-email' }, 'Notification email is invalid'],
      [{ disabled: 'yes' }, 'disabled must be a boolean'],
    ] as const;
    for (const [body, error] of cases) {
      const res = await request(app).patch(`/api/forms/${hashid}`).set(auth).send(body).expect(422);
      expect(res.body.error).toBe(error);
    }
  });

  it("hides other users' forms", async () => {
    const owner = await signUp();
    const other = await signUp();
    const { hashid } = await createForm(owner.auth);
    await request(app).get(`/api/forms/${hashid}`).set(other.auth).expect(404);
    await request(app).get(`/api/forms/${hashid}/submissions`).set(other.auth).expect(404);
    await request(app).delete(`/api/forms/${hashid}`).set(other.auth).expect(404);
    expect((await request(app).get('/api/forms').set(other.auth)).body.forms).toEqual([]);
  });

  it('pages submissions, toggles spam, deletes and exports CSV', async () => {
    const { auth } = await signUp();
    const { hashid } = await createForm(auth);
    for (let i = 1; i <= 3; i++) {
      await request(app).post(`/f/${hashid}`).send({ n: String(i), note: i === 3 ? '=HYPERLINK("x")' : 'ok, fine' }).expect(200);
    }

    const page1 = await request(app).get(`/api/forms/${hashid}/submissions?pageSize=2`).set(auth).expect(200);
    expect(page1.body).toMatchObject({ total: 3, page: 1, pageSize: 2 });
    expect(page1.body.items.map((s: { data: { n: string } }) => s.data.n)).toEqual(['3', '2']);

    const id = page1.body.items[0].id;
    await request(app).patch(`/api/forms/${hashid}/submissions/${id}`).set(auth).send({ spam: true }).expect(200);
    const spam = await request(app).get(`/api/forms/${hashid}/submissions?spam=1`).set(auth).expect(200);
    expect(spam.body.total).toBe(1);

    const form = await request(app).get(`/api/forms/${hashid}`).set(auth).expect(200);
    expect(form.body.form).toMatchObject({ submissionCount: 2, spamCount: 1 });

    await request(app).patch(`/api/forms/${hashid}/submissions/${id}`).set(auth).send({ spam: false }).expect(200);
    const csv = await request(app).get(`/api/forms/${hashid}/export`).set(auth).expect(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    const lines = csv.text.split('\r\n');
    expect(lines[0]).toBe('submitted_at,n,note');
    expect(lines[1]).toMatch(/,1,"ok, fine"$/);
    expect(lines[3]).toMatch(/,3,"'=HYPERLINK\(""x""\)"$/);

    await request(app).delete(`/api/forms/${hashid}/submissions/${id}`).set(auth).expect(204);
    await request(app).delete(`/api/forms/${hashid}/submissions/${id}`).set(auth).expect(404);
  });
});
