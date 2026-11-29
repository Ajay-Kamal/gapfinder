import './globals.css';
import Link from 'next/link';
import { serverClient } from '@/lib/supabase';
import { SignOut } from '@/components/client';

export const metadata = { title: 'GapFinder AI', description: 'Find what you don’t know' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const sb = await serverClient();
  const { data: { user } } = await sb.auth.getUser();
  return (
    <html lang="en"><body>
      <header className="nav">
        <Link href="/" className="brand">GapFinder AI</Link>
        {user && <div className="nav-user"><span className="muted">{user.email}</span><SignOut /></div>}
      </header>
      <main className="wrap">{children}</main>
    </body></html>
  );
}
