import express, { Request, Response } from 'express';
import { json } from 'express';
import { taskRouter } from './routes/tasks';
import { syncRouter } from './routes/sync';

const app = express();
app.use(json({ limit: '1mb' }));

app.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.use('/tasks', taskRouter);
app.use('/sync', syncRouter);

const port = process.env.PORT ? Number(process.env.PORT) : 3000;
app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`Server listening on http://localhost:${port}`);
});


