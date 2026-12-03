import { existsSync } from 'node:fs';
import path from 'node:path';
import fastifyCookie from '@fastify/cookie';
import fastifyHelmet from '@fastify/helmet';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { AppError, FsPhotoStore } from '@hybridx/core';
import type { Ctx, PhotoStore } from '@hybridx/core';
import type { Db } from '@hybridx/db';
import Fastify from 'fastify';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { COOKIE_DEV_NAME, COOKIE_SECURE_NAME, resolveSession } from './auth.ts';
import type { Config } from './config.ts';
import { registerRoutes } from './routes/index.ts';

declare module 'fastify' {
  interface FastifyRequest {
    userId: string | null;
  }
  interface FastifyInstance {
    config: Config;
    db: Db;
    cookieName: string;
    photos: PhotoStore;
    /** Throws 401 when the request has no valid session; returns the service context. */
    requireUser(req: FastifyRequest): Ctx;
  }
}

const STATUS: Record<AppError['code'], number> = {
  not_found: 404,
  conflict: 409,
  invalid: 400,
  forbidden: 403,
};

function problem(reply: FastifyReply, status: number, title: string, detail?: unknown) {
  return reply
    .status(status)
    .type('application/problem+json')
    .send({ type: 'about:blank', title, status, ...(detail !== undefined ? { detail } : {}) });
}

export async function buildApp(config: Config, db: Db): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    },
    trustProxy: config.TRUST_PROXY.split(',').map((s) => s.trim()),
    bodyLimit: 1_048_576,
  });

  app.decorate('config', config);
  app.decorate('db', db);
  app.decorate('photos', new FsPhotoStore(config.PHOTOS_DIR));
  app.decorate('cookieName', config.COOKIE_SECURE ? COOKIE_SECURE_NAME : COOKIE_DEV_NAME);
  app.decorateRequest('userId', null);
  app.decorate('requireUser', (req: FastifyRequest): Ctx => {
    if (!req.userId) throw Object.assign(new Error('Sign in required'), { statusCode: 401 });
    return { db, userId: req.userId };
  });

  await app.register(fastifyHelmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // blob: shows a picked photo before it is uploaded.
        imgSrc: ["'self'", 'data:', 'blob:'],
        styleSrc: ["'self'"],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
        manifestSrc: ["'self'"],
        workerSrc: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        baseUri: ["'none'"],
        objectSrc: ["'none'"],
      },
    },
    referrerPolicy: { policy: 'no-referrer' },
    strictTransportSecurity: { maxAge: 31_536_000, includeSubDomains: true },
  });
  app.addHook('onSend', async (_req, reply) => {
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  });
  await app.register(fastifyCookie);
  await app.register(fastifyRateLimit, {
    global: true,
    max: config.API_RATE_LIMIT,
    timeWindow: '1 minute',
    // Static files (the app shell, icons) are cheap; only API calls count toward the limit.
    allowList: (req) => !req.url.startsWith('/api/'),
    // Cloudflare passes the real client address; Zoraxy is the trusted hop.
    keyGenerator: (req) => (req.headers['cf-connecting-ip'] as string | undefined) ?? req.ip,
  });

  // Session → userId on every API request.
  app.addHook('onRequest', async (req) => {
    const token = req.cookies[app.cookieName];
    if (token) req.userId = await resolveSession(db, token, config.SESSION_TTL_DAYS);
  });

  // CSRF defence in depth (docs/security/overview.md): mutating API calls must be JSON from our app.
  app.addHook('preHandler', async (req, reply) => {
    if (!req.url.startsWith('/api/') || ['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
    if (req.headers['x-requested-with'] !== 'hybridx')
      return problem(reply, 403, 'Missing X-Requested-With header');
    const ct = req.headers['content-type'];
    // The one binary endpoint: progress photo upload (ADR-0010).
    const photoUpload = req.method === 'POST' && req.url.startsWith('/api/photos?');
    if (photoUpload && ct === 'image/jpeg') return;
    if (req.body !== undefined && !ct?.startsWith('application/json'))
      return problem(reply, 415, 'JSON only');
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError)
      return problem(
        reply,
        400,
        'Invalid request',
        err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    if (err instanceof AppError) return problem(reply, STATUS[err.code], err.message, err.details);
    const e = err as { statusCode?: number; message?: string };
    const status = e.statusCode ?? 500;
    if (status >= 500) req.log.error({ err }, 'request failed');
    return problem(reply, status, status >= 500 ? 'Internal error' : (e.message ?? 'Error'));
  });

  app.get('/healthz', async () => ({ ok: true }));
  await registerRoutes(app);

  // The built web app, with an SPA fallback for client-side routes.
  const webDist = config.WEB_DIST && path.resolve(config.WEB_DIST);
  if (webDist && existsSync(webDist)) {
    await app.register(fastifyStatic, { root: webDist, wildcard: false, index: ['index.html'] });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api/'))
        return reply.type('text/html').sendFile('index.html');
      return problem(reply, 404, 'Not found');
    });
  } else {
    app.setNotFoundHandler((_req, reply) => problem(reply, 404, 'Not found'));
  }
  return app;
}
