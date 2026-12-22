/** What this device remembers about its last sync. Kept with the other settings. */
import { z } from 'zod';
import { readSetting, writeSetting } from '@/lib/storage/settings';

const schema = z.object({
  userId: z.string().default(''),
  lastSyncedAt: z.string().default(''),
  base: z.record(z.string(), z.string()).default({}),
});
export type SyncMemory = z.infer<typeof schema>;

export const loadSyncMemory = () => readSetting('sync', schema, () => schema.parse({}));
export const saveSyncMemory = (memory: SyncMemory) => writeSetting('sync', memory);

/** After a restore replaces documents, compare both sides afresh so nothing newer is overwritten. */
export async function forgetSyncBase() {
  const memory = await loadSyncMemory();
  if (Object.keys(memory.base).length) await saveSyncMemory({ ...memory, base: {} });
}
