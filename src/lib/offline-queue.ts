const QUEUE_KEY = 'family_hub_offline_queue_v1';

export interface QueuedMutation {
  id: string;
  table: string;
  op: 'insert' | 'upsert' | 'update' | 'delete';
  payload?: Record<string, any> | Record<string, any>[];
  matchCol?: string;
  matchVal?: string;
  createdAt: number;
}

function readQueue(): QueuedMutation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedMutation[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function getPendingQueueCount(): number {
  return readQueue().length;
}

export function enqueueMutation(m: Omit<QueuedMutation, 'id' | 'createdAt'>) {
  const queue = readQueue();
  queue.push({
    ...m,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  });
  writeQueue(queue);
}

async function runSingleMutation(supabase: any, m: QueuedMutation): Promise<boolean> {
  try {
    let res: { error: any };
    if (m.op === 'insert') {
      res = await supabase.from(m.table).insert(m.payload);
    } else if (m.op === 'upsert') {
      res = await supabase.from(m.table).upsert(m.payload);
    } else if (m.op === 'update' && m.matchCol && m.matchVal !== undefined) {
      res = await supabase.from(m.table).update(m.payload).eq(m.matchCol, m.matchVal);
    } else if (m.op === 'delete' && m.matchCol && m.matchVal !== undefined) {
      res = await supabase.from(m.table).delete().eq(m.matchCol, m.matchVal);
    } else {
      return true;
    }

    if (res?.error) {
      console.warn(`[OfflineQueue] ${m.op} on ${m.table} failed:`, res.error);
      return false;
    }
    return true;
  } catch (err) {
    console.warn(`[OfflineQueue] ${m.op} on ${m.table} exception:`, err);
    return false;
  }
}

export async function executeDbMutation(
  supabase: any,
  m: Omit<QueuedMutation, 'id' | 'createdAt'>
): Promise<boolean> {
  const full: QueuedMutation = {
    ...m,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const queue = readQueue();
    queue.push(full);
    writeQueue(queue);
    return false;
  }

  const ok = await runSingleMutation(supabase, full);
  if (!ok) {
    const queue = readQueue();
    queue.push(full);
    writeQueue(queue);
  }
  return ok;
}

export async function flushOfflineQueue(supabase: any): Promise<boolean> {
  const queue = readQueue();
  if (queue.length === 0) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  const remaining: QueuedMutation[] = [];
  for (let i = 0; i < queue.length; i++) {
    const ok = await runSingleMutation(supabase, queue[i]);
    if (!ok) {
      // Preserve order: keep this and all subsequent mutations queued
      remaining.push(...queue.slice(i));
      break;
    }
  }

  writeQueue(remaining);
  return remaining.length === 0;
}
