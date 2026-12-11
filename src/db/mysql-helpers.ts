import { eq, inArray } from 'drizzle-orm';

export function isUniqueViolation(error: unknown): boolean {
  const value = error as { code?: string; errno?: number } | null;
  return value?.code === 'ER_DUP_ENTRY' || value?.errno === 1062;
}

/** MySQL has no SQL RETURNING clause. These helpers preserve the former route contract
 * by reading the affected row back on the same connection/transaction. */
export async function insertAndFetch(executor: any, table: any, values: any, projection?: any): Promise<any[]> {
  const result = await executor.insert(table).values(values);
  const header = result?.[0] ?? result;
  const insertId = Number(header?.insertId);
  if (!Number.isSafeInteger(insertId) || insertId <= 0) throw new Error('MySQL insert did not return a generated row ID.');
  const affectedRows = Math.max(1, Number(header?.affectedRows) || 1);
  const ids = Array.from({ length: affectedRows }, (_, index) => insertId + index);
  const rows = await executor.select(projection).from(table).where(inArray(table.id, ids)).orderBy(table.id);
  if (rows.length !== affectedRows) throw new Error('Inserted MySQL rows could not be read back.');
  return rows;
}

export async function updateAndFetch(executor: any, table: any, where: any, values: any, projection?: any): Promise<any[]> {
  const [existing] = await executor.select({ id: table.id }).from(table).where(where).limit(1);
  if (!existing) return [];
  await executor.update(table).set(values).where(where);
  const [row] = await executor.select(projection).from(table).where(eq(table.id, existing.id)).limit(1);
  return row ? [row] : [];
}

export async function deleteAndFetch(executor: any, table: any, where: any, projection?: any): Promise<any[]> {
  const [row] = await executor.select(projection).from(table).where(where).limit(1);
  if (row) await executor.delete(table).where(where);
  return row ? [row] : [];
}
