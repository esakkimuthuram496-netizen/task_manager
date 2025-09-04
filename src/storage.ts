
import { promises as fs } from 'fs';
import path from 'path';

export type TaskRecord = {
  id: string;
  title: string;
  description?: string | null;
  completed: boolean;
  // milliseconds since epoch; used for sync conflict resolution
  updatedAt: number;
  deleted?: boolean; // tombstone for deleted tasks
};

export type TaskUpsert = Omit<TaskRecord, 'updatedAt'> & { updatedAt?: number };

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'tasks.json');

let memory: Record<string, TaskRecord> = {};
let initialized = false;

async function ensureInitialized(): Promise<void> {
  if (initialized) return;
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as TaskRecord[];
    memory = Object.fromEntries(parsed.map((t) => [t.id, t]));
  } catch (err: unknown) {
    memory = {};
  }
  initialized = true;
}

async function persist(): Promise<void> {
  const all = Object.values(memory).sort((a, b) => a.updatedAt - b.updatedAt);
  await fs.writeFile(DATA_FILE, JSON.stringify(all, null, 2), 'utf8');
}

export async function listAll(): Promise<TaskRecord[]> {
  await ensureInitialized();
  return Object.values(memory);
}

export async function getById(id: string): Promise<TaskRecord | undefined> {
  await ensureInitialized();
  return memory[id];
}

export async function upsert(task: TaskUpsert): Promise<TaskRecord> {
  await ensureInitialized();
  const currentTime = Date.now();
  const next: TaskRecord = {
    ...task,
    updatedAt: task.updatedAt ?? currentTime,
    deleted: task.deleted ?? false,
  } as TaskRecord;

  const existing = memory[task.id];
  if (!existing || next.updatedAt >= existing.updatedAt) {
    memory[task.id] = next;
    await persist();
    return next;
  }
  return existing;
}

export async function remove(id: string, updatedAt?: number): Promise<TaskRecord | undefined> {
  await ensureInitialized();
  const currentTime = updatedAt ?? Date.now();
  const existing = memory[id];
  if (existing) {
    if (currentTime >= existing.updatedAt) {
      const tombstone: TaskRecord = { ...existing, deleted: true, updatedAt: currentTime };
      memory[id] = tombstone;
      await persist();
      return tombstone;
    }
    return existing;
  }
  // create a tombstone so deletions sync
  const tombstone: TaskRecord = { id, title: '', description: null, completed: false, deleted: true, updatedAt: currentTime };
  memory[id] = tombstone;
  await persist();
  return tombstone;
}

export async function bulkUpsert(tasks: TaskUpsert[]): Promise<TaskRecord[]> {
  await ensureInitialized();
  const results: TaskRecord[] = [];
  for (const t of tasks) {
    results.push(await upsert(t));
  }
  return results;
}

export async function since(sinceTs: number): Promise<TaskRecord[]> {
  await ensureInitialized();
  return Object.values(memory).filter((t) => t.updatedAt > sinceTs);
}


