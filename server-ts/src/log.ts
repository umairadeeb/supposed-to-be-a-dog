// Minimal logger. Callers pass codes and room codes only: never tokens, names, or guesses.
type Fields = Record<string, string | number | boolean | undefined>;

function line(level: string, msg: string, fields?: Fields): string {
  const extra = fields
    ? Object.entries(fields)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => ` ${k}=${String(v)}`)
        .join('')
    : '';
  return `${new Date().toISOString()} ${level} ${msg}${extra}`;
}

export const log = {
  info: (msg: string, fields?: Fields): void => console.log(line('INFO', msg, fields)),
  warn: (msg: string, fields?: Fields): void => console.warn(line('WARN', msg, fields)),
  error: (msg: string, fields?: Fields): void => console.error(line('ERROR', msg, fields))
};
