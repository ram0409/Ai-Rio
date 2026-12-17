import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/sora';
import '@fontsource-variable/manrope';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: { default: 'HealthMate AI', template: '%s · HealthMate AI' },
  description: 'A voice wellness and productivity assistant for people who work at computers.',
};
export const viewport: Viewport = { themeColor: '#070b1d' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
