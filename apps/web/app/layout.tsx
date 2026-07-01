import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DB Sentinel',
  description: 'Multi-database process monitoring and termination console',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
