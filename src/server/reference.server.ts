import { randomInt } from 'node:crypto'
import type { Db } from './db.server'

/** Returns the application's permanent 8-digit reference, creating it on first use. */
export async function getReferenceCode(db: Db, applicationId: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const row = await db.one<{ reference_code: string | null }>(`SELECT reference_code FROM applications WHERE id = $1`, [applicationId])
    if (row?.reference_code) return row.reference_code
    try {
      // "IS NULL" means two simultaneous requests can never overwrite each other.
      await db.query(`UPDATE applications SET reference_code = $1 WHERE id = $2 AND reference_code IS NULL`, [String(randomInt(10_000_000, 100_000_000)), applicationId])
    } catch {
      // Unique index collision: loop and draw another number.
    }
  }
  throw new Error('Could not create a reference number')
}
