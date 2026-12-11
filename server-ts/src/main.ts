import path from 'node:path';
import { createApp } from './app';
import { log } from './log';

/** Reads `name`, falling back to the pre-rename `legacy` variable. Remove once deployments use the new names. */
export function envWithLegacy(
  env: Record<string, string | undefined>,
  name: string,
  legacy: string
): string | undefined {
  return env[name] ?? env[legacy];
}

export function parseBind(bind: string): { host: string; port: number } {
  const match = /^\[?([^\]]+?)\]?:(\d+)$/.exec(bind);
  if (!match) {
    throw new Error('SUPPOSED_DOG_BIND must be a socket address like 127.0.0.1:3000');
  }
  const port = Number(match[2]);
  if (port > 65535) {
    throw new Error('SUPPOSED_DOG_BIND must be a socket address like 127.0.0.1:3000');
  }
  return { host: match[1], port };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const { host, port } = parseBind(envWithLegacy(process.env, 'SUPPOSED_DOG_BIND', 'DRAW_PARTY_BIND') ?? '127.0.0.1:3000');
  const staticDir = envWithLegacy(process.env, 'SUPPOSED_DOG_STATIC_DIR', 'DRAW_PARTY_STATIC_DIR') ?? 'client/dist';
  const app = createApp({ staticDir });
  app.server.listen(port, host, () => log.info(`supposed-dog-server listening on http://${host}:${port}`));

  const shutdown = (): void => {
    void app.close().then(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
