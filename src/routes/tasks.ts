 





import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import * as store from '../storage';

export const taskRouter = Router();

const TaskBody = z.object({
  title: z.string().min(1),
  description: z.string().optional().nullable(),
  completed: z.boolean().default(false),
});

taskRouter.get('/', async (_req: Request, res: Response) => {
  const tasks = await store.listAll();
  res.json(tasks.filter((t) => !t.deleted));
});

taskRouter.post('/', async (req: Request, res: Response) => {
  const parsed = TaskBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const id = uuidv4();
  const now = Date.now();
  const saved = await store.upsert({ id, ...parsed.data, updatedAt: now });
  res.status(201).json(saved);
});

taskRouter.get('/:id', async (req: Request, res: Response) => {
  const t = await store.getById(req.params.id);
  if (!t || t.deleted) return res.status(404).json({ error: 'Not found' });
  res.json(t);
});

taskRouter.put('/:id', async (req: Request, res: Response) => {
  const parsed = TaskBody.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const existing = await store.getById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  const updated = await store.upsert({
    id: existing.id,
    title: parsed.data.title ?? existing.title,
    description: parsed.data.description ?? existing.description,
    completed: parsed.data.completed ?? existing.completed,
    updatedAt: Date.now(),
    deleted: false,
  });
  res.json(updated);
});

taskRouter.delete('/:id', async (req: Request, res: Response) => {
  const deleted = await store.remove(req.params.id, Date.now());
  res.status(200).json(deleted);
});


