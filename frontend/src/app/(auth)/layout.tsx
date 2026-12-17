import { Orb } from '@/components/orb';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto grid min-h-dvh max-w-6xl items-center gap-10 px-4 py-10 lg:grid-cols-[1.1fr_1fr]">
      <div className="flex flex-col items-center gap-10 text-center lg:items-start lg:text-left">
        <Orb size={200} className="max-lg:!size-28" />
        <div>
          <p className="font-display text-3xl leading-tight font-semibold sm:text-4xl">
            Long hours at the screen, looked after.
          </p>
          <p className="mt-4 max-w-[48ch] text-muted">
            HealthMate reminds you to drink water, rest your eyes and get up, and answers in English or Tamil when you ask.
          </p>
        </div>
      </div>
      <main className="glass mx-auto w-full max-w-md rounded-3xl p-6 sm:p-8">{children}</main>
    </div>
  );
}
