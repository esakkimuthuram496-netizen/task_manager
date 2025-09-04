import { Router, Request, Response } from 'express';
import { z } from 'zod';
import * as store from '../storage';

export const syncRouter = Router();

// Client sends: lastSyncAt (ms) and a list of changes (upserts or deletions)
const Change = z.object({
  id: z.string(),
  title: z.string().default(''),
  description: z.string().nullable().optional(),
  completed: z.boolean().default(false),
  updatedAt: z.number().int().nonnegative(),
  deleted: z.boolean().optional().default(false),
});

const SyncRequest = z.object({
  lastSyncAt: z.number().int().nonnegative().default(0),
  changes: z.array(Change).default([]),
});

// Response: serverChanges and new lastSyncAt
syncRouter.post('/', async (req: Request, res: Response) => {
  const parsed = SyncRequest.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const { lastSyncAt, changes } = parsed.data;

  // 1) Apply client changes with last-writer-wins based on updatedAt
  if (changes.length > 0) {
    for (const c of changes) {
      if (c.deleted) {
        await store.remove(c.id, c.updatedAt);
      } else {
        await store.upsert({
          id: c.id,
          title: c.title,
          description: c.description ?? null,
          completed: c.completed,
          updatedAt: c.updatedAt,
          deleted: false,
        });
      }
    }
  }

  // 2) Return changes on the server since lastSyncAt
  const serverChanges = await store.since(lastSyncAt);
  const now = Date.now();
  res.json({ serverChanges, lastSyncAt: now });
});


