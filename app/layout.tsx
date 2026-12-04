import './globals.css';
import type { Metadata } from 'next';
export const metadata: Metadata={title:'Omnibus — GitHub, made explorable',description:'A live portfolio and explorer for GitHub projects.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
