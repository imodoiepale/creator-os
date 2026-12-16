// Line icons, 24px grid, 1.9 stroke. Drawn for this app (no third-party brand assets).
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { filled?: boolean; size?: number };
const base = (size = 26) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

export const IconHome = ({ filled, size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M3.5 10.2 12 3.5l8.5 6.7V20a1 1 0 0 1-1 1h-4.8v-6.2H9.3V21H4.5a1 1 0 0 1-1-1z" fill={filled ? 'currentColor' : 'none'} /></svg>
);
export const IconReels = ({ filled, size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="3" y="3" width="18" height="18" rx="5" fill={filled ? 'currentColor' : 'none'} />
    <path d="M3.5 8.5h17M8.5 3.5l3 5M14 3.5l3 5" stroke={filled ? '#000' : 'currentColor'} />
    <path d="m10.2 11.8 4.6 2.7-4.6 2.7z" fill={filled ? '#000' : 'currentColor'} stroke={filled ? '#000' : 'currentColor'} />
  </svg>
);
export const IconPlus = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3" y="3" width="18" height="18" rx="5" /><path d="M12 8v8M8 12h8" /></svg>
);
export const IconCalendar = ({ filled, size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" fill={filled ? 'currentColor' : 'none'} />
    <path d="M3.5 10h17M8 3v4M16 3v4" stroke={filled ? '#000' : 'currentColor'} />
    {filled ? <path d="M3.5 10h17" /> : null}
  </svg>
);
export const IconUser = ({ filled, size, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="8.5" r="4" fill={filled ? 'currentColor' : 'none'} /><path d="M4.5 20.5c1.3-3.6 4.2-5.4 7.5-5.4s6.2 1.8 7.5 5.4" fill={filled ? 'currentColor' : 'none'} /></svg>
);
export const IconHeart = ({ filled, size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 20.3S3.5 15.2 3.5 9.2A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 8.5 2.6c0 6-8.5 11.1-8.5 11.1z" fill={filled ? 'currentColor' : 'none'} /></svg>
);
export const IconComment = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M20.5 11.6a8.4 8.4 0 0 1-12.4 7.4L3.5 20.5l1.5-4.4a8.4 8.4 0 1 1 15.5-4.5z" /></svg>
);
export const IconSend = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M21 3.5 10.2 13.8M21 3.5l-6.6 17-4.2-6.7L3.5 9.7z" /></svg>
);
export const IconX = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IconBell = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2H4.5zM10 20.5a2.2 2.2 0 0 0 4 0" /></svg>
);
export const IconSound = ({ size, on, ...p }: P & { on?: boolean }) => (
  <svg {...base(size)} {...p}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
    {on ? <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /> : <path d="m16 9.5 5 5M21 9.5l-5 5" />}
  </svg>
);
export const IconGrid = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" /></svg>
);
export const IconChart = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 20V10M10 20V4M16 20v-7M21.5 20.5h-19" /></svg>
);
export const IconList = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12M4 6.5h.01M4 12h.01M4 17.5h.01" /></svg>
);
export const IconChevron = ({ size, dir = 'right', ...p }: P & { dir?: 'left' | 'right' | 'down' }) => (
  <svg {...base(size)} {...p} style={{ transform: dir === 'left' ? 'rotate(180deg)' : dir === 'down' ? 'rotate(90deg)' : undefined }}><path d="m9 5 7 7-7 7" /></svg>
);
export const IconCarousel = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="6.5" y="3.5" width="13.5" height="13.5" rx="2.5" /><path d="M4 7v11.5A2.5 2.5 0 0 0 6.5 21H17" /></svg>
);
export const IconSparkle = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 3.5 13.8 10l6.7 2-6.7 2L12 20.5 10.2 14l-6.7-2 6.7-2zM19 3.5v3M17.5 5h3" /></svg>
);
export const IconImage = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="3" /><circle cx="9" cy="9" r="1.8" /><path d="m20.5 15.5-5-5L5 20.5" /></svg>
);
export const IconTrash = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" /></svg>
);
export const IconUp = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="m6 14 6-6 6 6" /></svg>
);
export const IconDown = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="m6 10 6 6 6-6" /></svg>
);
export const IconPlay = ({ filled, size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="2.5" y="5" width="19" height="14" rx="4" fill={filled ? 'currentColor' : 'none'} />
    <path d="m10 9.2 5 2.8-5 2.8z" fill={filled ? '#000' : 'currentColor'} stroke={filled ? '#000' : 'currentColor'} />
  </svg>
);
export const IconQueue = ({ filled, size, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="3.5" y="4" width="17" height="5" rx="2" fill={filled ? 'currentColor' : 'none'} />
    <rect x="3.5" y="11" width="17" height="5" rx="2" />
    <path d="M6 20.5h12" />
  </svg>
);
export const IconCamera = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><rect x="2.5" y="6" width="13.5" height="12" rx="3" /><path d="m16 10 5.5-3v10L16 14" /></svg>
);
export const IconMusic = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M9 17.5V5.5l10.5-2v12" /><circle cx="6.3" cy="17.5" r="2.7" /><circle cx="16.8" cy="15.5" r="2.7" /></svg>
);
export const IconUpload = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M12 15.5V4M7 8.5 12 3.5l5 5M4 15v3.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V15" /></svg>
);
export const IconFlip = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M4 9a8 8 0 0 1 14-3.5L20 8M20 4v4h-4M20 15a8 8 0 0 1-14 3.5L4 16M4 20v-4h4" /></svg>
);
export const IconCheck = ({ size, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
