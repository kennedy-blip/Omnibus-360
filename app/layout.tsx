import './globals.css';
import type { Metadata, Viewport } from 'next';
import { ServiceWorkerRegistration } from './components/AppInstallActions';
export const metadata: Metadata = {
  title: 'Omnibus — GitHub, made explorable',
  description: 'A live portfolio and explorer for GitHub projects.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Omnibus', statusBarStyle: 'black-translucent' },
  icons: { icon: [{ url: '/icons/omnibus-192.png', sizes: '192x192', type: 'image/png' }], apple: '/icons/omnibus-192.png' },
};
export const viewport: Viewport = { themeColor: '#090b0d', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><ServiceWorkerRegistration/>{children}</body></html>;
}
