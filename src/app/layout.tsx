import type { Metadata, Viewport } from 'next';
import { Overpass, Overpass_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { AUTHOR, SITE_DESCRIPTION, SITE_NAME, absoluteUrl } from '@/lib/site';
import { Analytics } from '@/components/site/Analytics';
import './globals.css';

const overpass = Overpass({ subsets: ['latin'], variable: '--font-overpass', display: 'swap' });
const overpassMono = Overpass_Mono({ subsets: ['latin'], variable: '--font-overpass-mono', display: 'swap', preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(absoluteUrl('/')),
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [AUTHOR],
  creator: AUTHOR.name,
  publisher: AUTHOR.name,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f1f4f3',
};

// Runs before first paint so a saved dark theme does not flash light.
const themeScript = `try{if(localStorage.getItem('zui-canvas:theme')==='dark')document.documentElement.dataset.theme='dark'}catch{}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${overpass.variable} ${overpassMono.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
