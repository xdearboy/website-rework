export type LogLevel = 'info' | 'warn' | 'error';

function emit(level: LogLevel, type: string, fields: Record<string, unknown> = {}): void {
  const payload = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    type,
    ...fields,
  });

  if (level === 'error') {
    console.error(payload);
    return;
  }
  console.log(payload);
}

export function logInfo(type: string, fields?: Record<string, unknown>): void {
  emit('info', type, fields);
}

export function logWarn(type: string, fields?: Record<string, unknown>): void {
  emit('warn', type, fields);
}

export function logError(type: string, err: unknown, fields?: Record<string, unknown>): void {
  const message = err instanceof Error ? err.message : String(err);
  emit('error', type, { error: message, ...fields });
}
