'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { AppShell } from '@/components/app-shell';
import { EyeBreakProvider } from '@/components/eye-break';
import { Orb } from '@/components/orb';
import { Realtime } from '@/components/realtime';
import { useAuth } from '@/lib/auth';

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user === null) router.replace('/login');
    else if (user && !user.onboardingCompleted) router.replace('/onboarding');
  }, [user, router]);

  // The API enforces access; this only avoids rendering screens that would fail.
  if (!user?.onboardingCompleted) {
    return (
      <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading">
        <Orb state="thinking" size={96} />
      </div>
    );
  }
  return (
    <EyeBreakProvider>
      <Realtime />
      <AppShell>{children}</AppShell>
    </EyeBreakProvider>
  );
}
