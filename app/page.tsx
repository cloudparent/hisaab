import { startDemo } from './actions';
import { Submit } from '@/components/forms';

export const dynamic = 'force-dynamic';

export default async function Home({ searchParams }: { searchParams: Promise<{ ended?: string; busy?: string }> }) {
  const { ended, busy } = await searchParams;
  return (
    <main className="cover">
      <div className="cover-book">
        <p className="brand">Hisaab</p>
        <h1>See where your money went this month</h1>
        <p className="lead">Keep a passbook of what comes in and goes out, set budgets, and get short insights with every figure checked against your entries.</p>
        {ended && <p className="notice" role="status">That demo account has closed. You can open a new one.</p>}
        {busy && <p className="notice" role="status">Too many demo accounts were opened today. Try again tomorrow.</p>}
        <form action={startDemo}><Submit className="button gold" busy="Opening…">Open a demo account</Submit></form>
        <p className="small">No sign-up. It opens with six months of invented entries, and closes after 7 days without a visit. Please don’t enter real bank details.</p>
      </div>
    </main>
  );
}
