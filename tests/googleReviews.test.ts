/**
 * The public Google reviews endpoint: off until configured, never cached.
 * (The Places API mapping is tested in googleReviews.service.test.ts.)
 */

import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootstrap } from './support';

let app: Awaited<ReturnType<typeof bootstrap>>;
beforeAll(async () => {
  app = await bootstrap();
});

describe('the public endpoint', () => {
  it('says the section is off until a key and place ID are set, and is never cached', async () => {
    const res = await request(app).get('/api/v1/public/google-reviews').expect(200);
    expect(res.body.data).toEqual({ enabled: false });
    expect(res.headers['cache-control']).toBe('no-store');
  });
});
