import { createHash, timingSafeEqual } from 'node:crypto';
import { today } from '@/lib/date';
import { runDailyJob } from '@/lib/jobs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const hash = (s: string) => createHash('sha256').update(s).digest();

/** Vercel sends CRON_SECRET in the Authorization header. Anyone else is turned away. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(hash(request.headers.get('authorization') ?? ''), hash(`Bearer ${secret}`)))
    return Response.json({ error: 'Not allowed' }, { status: 401 });
  return Response.json(await runDailyJob(today()));
}
