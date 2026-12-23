import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { query } from './db';

const COOKIE = 'hisaab_demo';

/** The cookie holds a random ID that page scripts can't read. Every query is limited to that ID. */
export async function setWorkspace(id: string) {
  (await cookies()).set(COOKIE, id, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 7,
  });
}
export async function clearWorkspace() { (await cookies()).delete(COOKIE); }

export async function currentWorkspace(): Promise<string | null> {
  const id = (await cookies()).get(COOKIE)?.value;
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const [row] = await query<{ id: string }>('UPDATE workspaces SET last_seen=now() WHERE id=$1::uuid RETURNING id', [id]);
  return row?.id ?? null;
}
export async function requireWorkspace(): Promise<string> {
  return (await currentWorkspace()) ?? redirect('/?ended=1');
}
