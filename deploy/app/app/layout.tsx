import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/inter';
import './globals.css';
import { SwRegister } from './sw-register';

export const metadata: Metadata = {
  title: 'Creator OS',
  description: 'Review every finished piece and send the good ones to Postiz.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Creator OS', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#000000',
};

const RELOAD_ON_STALE = `(function(){function stale(x){var m=(x&&(x.message||x))+'';return (x&&x.name==='ChunkLoadError')||/ChunkLoadError|Loading chunk [^ ]+ failed|Failed to fetch dynamically imported module/.test(m)}
function go(){try{var k='dan.reloadedAt',t=+sessionStorage.getItem(k)||0;if(Date.now()-t<15000)return;sessionStorage.setItem(k,String(Date.now()))}catch(e){}location.reload()}
addEventListener('error',function(e){if(stale(e.error)||stale(e.message))go()});
addEventListener('unhandledrejection',function(e){if(stale(e.reason))go()});})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* After a deploy, an open page can ask for code files that no longer exist (ChunkLoadError):
            reload once to pick up the new version instead of showing an error screen. */}
        <script dangerouslySetInnerHTML={{ __html: RELOAD_ON_STALE }} />
      </head>
      <body>
        {children}
        <SwRegister />
      </body>
    </html>
  );
}
