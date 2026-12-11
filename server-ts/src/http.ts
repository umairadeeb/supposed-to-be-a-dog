import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import pkg from '../package.json' with { type: 'json' };

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav'
};

export function cacheControlFor(pathname: string): string | null {
  if (pathname.startsWith('/api/') || pathname.startsWith('/ws')) {
    return 'no-store';
  }
  if (
    pathname === '/' ||
    pathname === '/index.html' ||
    pathname === '/sw.js' ||
    pathname === '/join' ||
    pathname.startsWith('/join/')
  ) {
    return 'no-cache';
  }
  if (pathname.startsWith('/assets/')) {
    return 'public, max-age=31536000, immutable';
  }
  return null;
}

export interface HealthResponse {
  ok: true;
  service: 'supposed-dog-server';
  version: string;
  gitSha?: string;
  gitBranch?: string;
  deploymentId?: string;
  environmentName?: string;
}

function cleanEnvValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function firstEnv(env: Record<string, string | undefined>, names: string[]): string | undefined {
  for (const name of names) {
    const value = cleanEnvValue(env[name]);
    if (value !== undefined) {
      return value;
    }
  }
  return undefined;
}

export function buildHealthResponse(env: Record<string, string | undefined>): HealthResponse {
  const response: HealthResponse = { ok: true, service: 'supposed-dog-server', version: pkg.version };
  const gitSha = firstEnv(env, ['RAILWAY_GIT_COMMIT_SHA', 'GIT_SHA']);
  const gitBranch = firstEnv(env, ['RAILWAY_GIT_BRANCH', 'GIT_BRANCH']);
  const deploymentId = firstEnv(env, ['RAILWAY_DEPLOYMENT_ID', 'DEPLOYMENT_ID']);
  const environmentName = firstEnv(env, ['RAILWAY_ENVIRONMENT_NAME', 'ENVIRONMENT_NAME']);
  if (gitSha !== undefined) response.gitSha = gitSha;
  if (gitBranch !== undefined) response.gitBranch = gitBranch;
  if (deploymentId !== undefined) response.deploymentId = deploymentId;
  if (environmentName !== undefined) response.environmentName = environmentName;
  return response;
}

async function fileIfExists(file: string): Promise<string | null> {
  try {
    const info = await stat(file);
    if (info.isDirectory()) {
      return fileIfExists(path.join(file, 'index.html'));
    }
    return info.isFile() ? file : null;
  } catch {
    return null;
  }
}

/** Serves the built client; unknown paths fall back to index.html (SPA routing). */
export function createRequestHandler(staticDir: string, env: Record<string, string | undefined> = process.env) {
  const root = path.resolve(staticDir);

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const pathname = url.pathname;
    const cacheControl = cacheControlFor(pathname);
    if (cacheControl) {
      res.setHeader('Cache-Control', cacheControl);
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }

    if (pathname === '/api/health') {
      const body = JSON.stringify(buildHealthResponse(env));
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(req.method === 'HEAD' ? undefined : body);
      return;
    }
    if (pathname.startsWith('/api/')) {
      res.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"not_found"}');
      return;
    }

    let relative: string;
    try {
      relative = decodeURIComponent(pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    // Resolve inside the root only; anything that escapes it is treated as a missing file.
    const candidate = path.resolve(root, `.${path.posix.normalize(`/${relative}`)}`);
    const inside = candidate === root || candidate.startsWith(root + path.sep);
    const file = (inside ? await fileIfExists(candidate) : null) ?? (await fileIfExists(path.join(root, 'index.html')));
    if (!file) {
      res.writeHead(404).end();
      return;
    }

    const headers: Record<string, string> = {
      'Content-Type': CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream'
    };
    if (req.method === 'HEAD') {
      res.writeHead(200, headers).end();
      return;
    }
    res.writeHead(200, headers);
    createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res);
  };
}
