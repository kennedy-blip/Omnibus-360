import './globals.css';
import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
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
  return <html lang="en"><body><ServiceWorkerRegistration/><Script defer src="https://home-beacon.vercel.app/home-beacon.js?v=2.2.0" data-project-id="b6c0f2f0-2719-4077-a91f-0b93fe953b91" data-supabase-url="https://suaukmetnxjciwmejofj.supabase.co" data-publishable-key="sb_publishable_nHxMdQ3LWqSOVOjxZHDWhQ_T8f0uZO-" strategy="afterInteractive"/>{children}</body></html>;
}
