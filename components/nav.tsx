'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [['/app', 'This month'], ['/app/transactions', 'Passbook'], ['/app/plan', 'Budgets']];
export function Nav() {
  const path = usePathname();
  return <nav aria-label="Main">{links.map(([href, label]) =>
    <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}</nav>;
}
