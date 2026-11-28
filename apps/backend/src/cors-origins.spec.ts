import { Controller, Get, INestApplication, Module, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { corsOptions, isAllowedOrigin, PRODUCTION_ORIGINS } from './cors-origins';

describe('isAllowedOrigin', () => {
  it('allows each production site', () => {
    expect(PRODUCTION_ORIGINS).toEqual(['https://ordpool.space', 'https://cat21.space', 'https://cubes.haushoppe.art']);
    for (const origin of PRODUCTION_ORIGINS) expect(isAllowedOrigin(origin)).toBe(true);
  });

  it('allows a local dev server on any port', () => {
    for (const origin of ['http://localhost:4203', 'http://localhost:4201', 'http://127.0.0.1:8080']) {
      expect(isAllowedOrigin(origin)).toBe(true);
    }
  });

  it('refuses look-alikes, other schemes and the opaque origin', () => {
    for (const origin of [
      'https://cubes.haushoppe.art.example.com',
      'https://evil-ordpool.space',
      'http://ordpool.space',
      'https://ordpool.space/',
      'https://haushoppe.art',
      'https://genesis.haushoppe.art',
      'http://localhost:4200.example.com',
      'http://localhost',
      'https://localhost:4200',
      'http://0.0.0.0:4200',
      'null',
    ]) {
      expect([origin, isAllowedOrigin(origin)]).toEqual([origin, false]);
    }
  });
});

@Controller()
class ProbeController {
  @Get('probe')
  get(): string {
    return 'ok';
  }

  @Post('probe')
  post(): string {
    return 'posted';
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

/**
 * The options as Nest applies them over real HTTP, since the header a browser
 * acts on is written by the `cors` middleware, not by `isAllowedOrigin`.
 */
describe('corsOptions over HTTP', () => {
  let app: INestApplication;
  let base: string;

  beforeAll(async () => {
    app = await NestFactory.create(ProbeModule, { logger: false });
    app.enableCors(corsOptions);
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (origin?: string) => fetch(`${base}/probe`, { headers: origin ? { Origin: origin } : {} });

  it('echoes an allowed origin', async () => {
    const res = await get('https://cubes.haushoppe.art');
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://cubes.haushoppe.art');
    expect(res.headers.get('vary')).toContain('Origin');
  });

  it('echoes a local dev server', async () => {
    const res = await get('http://localhost:4203');
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:4203');
  });

  it('sends a foreign origin no allow-origin header', async () => {
    const res = await get('https://example.com');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('sends the opaque origin of a sandboxed iframe no allow-origin header', async () => {
    const res = await get('null');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('serves a request without an Origin header', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
  });

  it('answers the preflight for an allowed origin and not for a foreign one', async () => {
    const preflight = (origin: string) => fetch(`${base}/probe`, {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
    });
    const allowed = await preflight('https://ordpool.space');
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://ordpool.space');
    expect(allowed.headers.get('access-control-allow-methods')).toContain('POST');

    const foreign = await preflight('https://example.com');
    expect(foreign.headers.get('access-control-allow-origin')).toBeNull();
  });
});
