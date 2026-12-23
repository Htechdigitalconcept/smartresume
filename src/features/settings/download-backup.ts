import { downloadBytes } from '@/lib/export';
import { exportBackup, type Backup } from '@/lib/storage/backup';

/** Saves everything on this device to one file. */
export async function downloadBackup(): Promise<Backup> {
  const data = await exportBackup();
  downloadBytes(new TextEncoder().encode(JSON.stringify(data, null, 2)), `smartresume-backup-${data.exportedAt.slice(0, 10)}.json`, 'application/json');
  return data;
}
