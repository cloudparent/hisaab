import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/anek-latin/wdth.css';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Hisaab: see where your money went', template: '%s | Hisaab' },
  description: 'A personal finance app with a passbook, budgets, automatic monthly entries and AI insights that are checked against your own figures.',
};
export const viewport: Viewport = { themeColor: '#1c2f63' };

export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
