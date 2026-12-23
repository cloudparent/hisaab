import Link from 'next/link';
import { endDemo } from '../actions';
import { Nav } from '@/components/nav';
import { Submit } from '@/components/forms';

export const dynamic = 'force-dynamic';
export const maxDuration = 45;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="top"><div>
        <Link href="/app" className="brand">Hisaab</Link><Nav />
        <form action={endDemo}><Submit className="link light" busy="Closing…">Delete demo account</Submit></form>
      </div></header>
      <main className="page">{children}</main>
    </>
  );
}
