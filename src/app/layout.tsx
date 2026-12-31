import type { Metadata, Viewport } from 'next';
import './globals.css';
import { FamilyProvider } from '@/context/family-context';
import { AppShell } from '@/components/app-shell';

export const metadata: Metadata = {
  title: 'Family Hub',
  description:
    'Gemeinsame Familien-Applikation für Termine, Einkaufsliste, Haushaltsbedarf, ToDos und Freizeitplanung.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Family Hub',
  },
};

export const viewport: Viewport = {
  themeColor: '#5C5A52',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de-CH" className="h-full antialiased font-sans" suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-[#F3F2EF] text-[#242320]" suppressHydrationWarning>
        <FamilyProvider>
          <AppShell>{children}</AppShell>
        </FamilyProvider>
      </body>
    </html>
  );
}
