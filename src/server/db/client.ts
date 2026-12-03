import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export const sql = postgres(process.env.DATABASE_URL ?? '', {
  connect_timeout: 5,
  idle_timeout: 20,
  max: 10,
  onnotice: () => {},
});

export const db = drizzle(sql, { schema });

export async function pingDatabase(): Promise<boolean> {
  if (!process.env.DATABASE_URL) return true;
  await sql`SELECT 1`;
  return true;
}
