'use client';
import { useEffect, useState } from 'react';

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** "Install app": Chrome/Edge/Android use the browser's install prompt; iPhone/iPad get the Share-sheet steps.
 *  Hidden once the app already runs installed (standalone). */
export function InstallApp() {
  const [evt, setEvt] = useState<BIP | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    setInstalled(matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    const on = (e: Event) => { e.preventDefault(); setEvt(e as BIP); };
    const done = () => { setInstalled(true); setEvt(null); };
    addEventListener('beforeinstallprompt', on);
    addEventListener('appinstalled', done);
    return () => { removeEventListener('beforeinstallprompt', on); removeEventListener('appinstalled', done); };
  }, []);
  if (installed) return null;
  const click = async () => {
    if (evt) { await evt.prompt(); await evt.userChoice; setEvt(null); } else setHelp((h) => !h);
  };
  return (
    <>
      <button className="prof-btn install" onClick={click}>Install app</button>
      {help && (
        <p className="install-help">
          {ios
            ? <>In Safari: tap <b>Share</b> <span aria-hidden>⎋</span>, then <b>Add to Home Screen</b>.</>
            : <>Use the browser menu: <b>Install Creator OS</b> (Chrome / Edge: the install icon in the address bar, or ⋮ → <b>Install app</b>).</>}
        </p>
      )}
    </>
  );
}
