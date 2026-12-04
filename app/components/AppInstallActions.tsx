'use client';

import { useEffect, useState } from 'react';
import { Download, MonitorDown, X } from 'lucide-react';

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }> };
type ApkRelease = { available: boolean; tag?: string; url?: string; name?: string };

export function ServiceWorkerRegistration() {
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  return null;
}

export function AppInstallActions() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [release, setRelease] = useState<ApkRelease>({ available: false });
  const [apkLoading, setApkLoading] = useState(true);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => { setInstalled(true); setInstallPrompt(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    fetch('/api/releases/latest-apk').then(async (response) => {
      const data = await response.json();
      if (response.ok) setRelease(data);
    }).catch(() => {}).finally(() => setApkLoading(false));
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  async function install() {
    if (!installPrompt) { setShowHelp(true); return; }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') setInstallPrompt(null);
  }

  return <>
    <div className="install-actions">
      <button className="install-button" onClick={install} aria-label={installed ? 'App installed' : 'Install Omnibus app'}>
        <MonitorDown size={14}/>{installed ? 'INSTALLED' : 'INSTALL APP'}
      </button>
      {release.available && release.url ? <a className="apk-button" href={release.url} aria-label={`Download Android APK ${release.tag}`}><Download size={14}/> APK {release.tag?.replace(/^android-v/i, 'v')}</a> : <button className="apk-button apk-disabled" disabled title={apkLoading ? 'Checking GitHub releases' : 'No APK release published yet'}><Download size={14}/>{apkLoading ? 'CHECKING APK' : 'ANDROID APK SOON'}</button>}
    </div>
    {showHelp && <div className="install-backdrop" role="presentation" onClick={() => setShowHelp(false)}><section className="install-dialog" role="dialog" aria-modal="true" aria-labelledby="install-title" onClick={(e) => e.stopPropagation()}><button className="install-close" onClick={() => setShowHelp(false)} aria-label="Close install help"><X size={18}/></button><div className="eyebrow"><span className="dot"/> INSTALL OMNIBUS</div><h2 id="install-title">Take the explorer with you.</h2><p>Install Omnibus for a standalone app experience. On desktop, use your browser’s install icon or menu. On iPhone or iPad, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>. Android users can install the PWA from Chrome or download the signed APK when a release is available.</p><button className="filter" onClick={() => setShowHelp(false)}>GOT IT</button></section></div>}
  </>;
}
