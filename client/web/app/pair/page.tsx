import type { Metadata } from 'next';
import { Smartphone } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Sign in on your phone',
  robots: { index: false },
};

/**
 * Where a BROWSER lands when it scans the "Sign in on your phone" QR from
 * Settings → Logins (`<brain>/pair#v=1&code=…`). The Jackdaw app parses that
 * URL itself and never opens it; this page is for the system camera. On a
 * single-host install every non-/api path reaches this app, so without it the
 * scan fell through the session gate to the login screen.
 *
 * Public (see PUBLIC_PREFIXES in middleware.ts) and static: the code lives in
 * the URL fragment, which no server sees, and this page never reads or shows
 * it. It only says what to do. The brain serves the same words at its own
 * `/pair` for split deployments, where the QR points at the brain's origin.
 */
export default function PairPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <section
        aria-labelledby="pair-title"
        className="w-full max-w-sm rounded-xl border border-border bg-card text-card-foreground"
      >
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 md:px-5">
          <Smartphone className="size-4 text-muted-foreground" />
          <h1 id="pair-title" className="text-sm font-semibold">
            Sign in on your phone
          </h1>
        </div>
        <p className="p-4 text-sm text-muted-foreground md:p-5">
          In the MantleOS phone app, tap{' '}
          <span className="text-card-foreground">Scan a sign-in code</span>. The code works once.
        </p>
      </section>
    </main>
  );
}
