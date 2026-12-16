'use client';
import { isBrand } from '@/lib/brands';
import { useMyBrands } from './me';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { m, useDragControls } from 'motion/react';
import { api } from './api';
import { normTags, type ApproveBody, type Piece, type Platform } from '@/lib/types';
import { defaultChannels } from './api';
import { PlatformIcon } from './PlatformIcon';
import { BRANDS, type Brand } from '@/lib/brands';

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const controls = useDragControls();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // one Escape closes one sheet: the top one (a picker opened from a form must not take the form with it)
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && [...document.querySelectorAll('.sheet')].pop() === box.current) onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  // iOS sheet feel (vaul / Ionic constants): 500 ms, cubic-bezier(0.32,0.72,0,1); drag the handle down to close.
  // Rendered into <body> so it always sits above the tab bar and any scrolling pane.
  if (typeof document === 'undefined') return null;
  return createPortal(
    <>
      <m.div className="sheet-backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} />
      <m.div
        ref={box}
        className="sheet"
        role="dialog"
        aria-label={title}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%', transition: { duration: 0.32, ease: [0.32, 0.72, 0, 1] } }}
        transition={{ duration: 0.5, ease: [0.32, 0.72, 0, 1] }}
        drag="y"
        dragListener={false}
        dragControls={controls}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.05, bottom: 0.8 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 110 || info.velocity.y > 450) onClose();
        }}
      >
        <div className="sheet-handle" onPointerDown={(e) => controls.start(e)}>
          <div className="sheet-grab" />
          <div className="sheet-head">
            <h2>{title}</h2>
            <button className="icon-btn" aria-label="Close" onClick={onClose}>✕</button>
          </div>
        </div>
        <div className="sheet-body">{children}</div>
      </m.div>
    </>,
    document.body,
  );
}

const PLAT: { id: Platform; label: string }[] = [
  { id: 'youtube', label: 'YouTube' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'tiktok', label: 'TikTok' },
];

export function ApproveSheet({ piece, preset, onClose, onSubmit }: { piece: Piece; preset?: Partial<ApproveBody>; onClose: () => void; onSubmit: (b: ApproveBody) => void }) {
  const [chosen, setChosen] = useState<string[]>(preset?.channels || defaultChannels(piece));
  const platforms = [...new Set(chosen.map((k) => k.split(':')[1] as Platform))];
  const [when, setWhen] = useState<'slot' | 'now'>(preset?.when || 'slot');
  const [title, setTitle] = useState(piece.title || piece.hook || '');
  const [caption, setCaption] = useState(piece.caption || '');
  const [tags, setTags] = useState((piece.hashtags || []).map((t) => '#' + t).join(' '));
  const [yt, setYt] = useState<ApproveBody['youtube_visibility']>('public');
  const [tt, setTt] = useState<ApproveBody['tiktok_privacy']>('PUBLIC_TO_EVERYONE');
  const [draft, setDraft] = useState<NonNullable<ApproveBody['draft']>>('publish');
  const [igAs, setIgAs] = useState<NonNullable<ApproveBody['instagram_as']>>('post');
  const [channels, setChannels] = useState<Record<string, Record<string, { name: string }>> | null>(null);
  const [chErr, setChErr] = useState<string | null>(null);
  const [ttInfo, setTtInfo] = useState<{ locked_privacy: string | null; method: string } | null>(null);

  useEffect(() => {
    api.integrations().then((r) => {
      setChannels(r.brands);
      // only pre-tick channels that are actually connected in Postiz
      if (r.ok) setChosen((cur) => cur.filter((k) => { const [b, p] = k.split(':'); return !!r.brands?.[b]?.[p]; }));
      if (r.tiktok) {
        setTtInfo(r.tiktok);
        if (r.tiktok.locked_privacy) setTt(r.tiktok.locked_privacy as ApproveBody['tiktok_privacy']);
      }
      if (!r.ok) setChErr(r.error || 'Postiz unreachable');
    }).catch((e) => setChErr(e.message));
  }, []);

  const toggle = (k: string) => setChosen((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));
  // the piece's own brand first, then the other brand (cross-post, e.g. a book carousel on both Instagrams)
  const mine = useMyBrands();
  const brandOrder: Brand[] = [piece.brand, ...mine.filter((b) => b !== piece.brand)].filter(isBrand);
  const needTitle = platforms.includes('youtube');
  const titleOk = !needTitle || (title.trim().length >= 2 && title.trim().length <= 100);
  const ok = platforms.length > 0 && titleOk;

  return (
    <Sheet title="Approve & post" onClose={onClose}>
      <div className="field">
        <label>Post to</label>
        {brandOrder.map((b) => (
          <div key={b} className="brand-block">
            <div className="brand-row">
              <span className={`brand-av ${b}`}>{BRANDS[b].initial}</span>
              <b>{BRANDS[b].name}</b>
              <span className="muted">{BRANDS[b].handle}</span>
            </div>
            <div className="plat-row">
              {PLAT.filter((p) => !(piece.format === '4x5' && p.id === 'youtube')).map((p) => {
                const k = `${b}:${p.id}`;
                const on = chosen.includes(k);
                const ch = channels?.[b]?.[p.id];
                return (
                  <button key={k} className={`plat ${on ? 'on' : ''} ${channels && !ch ? 'off' : ''}`} aria-pressed={on} onClick={() => toggle(k)}>
                    <span className="plat-top"><PlatformIcon p={p.id} size={26} /><span className="tick">{on ? '✓' : ''}</span></span>
                    <span className="plat-ch">{channels ? (ch ? ch.name : 'not connected') : '…'}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        {chErr && <p className="warn">Postiz: {chErr}. Approvals wait in the queue until it is reachable.</p>}
      </div>

      <div className="field">
        <label>Post as</label>
        <div className="seg">
          <button className={draft === 'publish' ? 'on' : ''} onClick={() => setDraft('publish')}>Publish</button>
          <button className={draft === 'postiz' ? 'on' : ''} onClick={() => setDraft('postiz')}>Draft in Postiz</button>
          <button className={draft === 'platform' ? 'on' : ''} onClick={() => setDraft('platform')}>Platform draft</button>
        </div>
        {draft === 'postiz' && <p className="muted small">Saved as a draft in Postiz only. Nothing reaches any platform until you publish it from Postiz.</p>}
        {draft === 'platform' && <p className="muted small">TikTok: inbox draft to finish in the TikTok app. YouTube: uploaded as private. Instagram has no drafts, so it stays a Postiz draft.</p>}
      </div>

      {draft === 'publish' && <div className="field">
        <label>When</label>
        <div className="seg">
          <button className={when === 'slot' ? 'on' : ''} onClick={() => setWhen('slot')}>Next free slot</button>
          <button className={when === 'now' ? 'on' : ''} onClick={() => setWhen('now')}>Now</button>
        </div>
      </div>}

      {needTitle && (
        <div className="field">
          <label>YouTube title <span className={`count ${titleOk ? '' : 'bad'}`}>{title.trim().length}/100</span></label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} />
          <div className="seg small">
            {(['public', 'unlisted', 'private'] as const).map((v) => (
              <button key={v} className={yt === v ? 'on' : ''} onClick={() => setYt(v)}>{v}</button>
            ))}
          </div>
        </div>
      )}

      <div className="field">
        <label>Caption <span className={`count ${platforms.includes('tiktok') && caption.length > 1900 ? 'bad' : ''}`}>{caption.length}/{platforms.includes('tiktok') ? 2000 : 2200}</span></label>
        <textarea rows={4} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={2200} />
      </div>

      <div className="field">
        <label>Hashtags</label>
        <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="#meditation #monk" autoCapitalize="off" autoCorrect="off" />
        {platforms.includes('instagram') && normTags(tags).length > 5 && <p className="warn">Instagram allows 5 hashtags: the first 5 are used there.</p>}
      </div>

      {platforms.includes('instagram') && piece.format !== '4x5' && (
        <div className="field">
          <label>Instagram as</label>
          <div className="seg">
            {([['post', 'Reel'], ['story', 'Story'], ['both', 'Reel + Story']] as const).map(([v, l]) => (
              <button key={v} className={igAs === v ? 'on' : ''} onClick={() => setIgAs(v)}>{l}</button>
            ))}
          </div>
        </div>
      )}

      {platforms.includes('tiktok') && (
        <div className="field">
          <label>TikTok visibility</label>
          <select value={tt} disabled={!!ttInfo?.locked_privacy} onChange={(e) => setTt(e.target.value as ApproveBody['tiktok_privacy'])}>
            <option value="PUBLIC_TO_EVERYONE">Everyone</option>
            <option value="FOLLOWER_OF_CREATOR">Followers</option>
            <option value="MUTUAL_FOLLOW_FRIENDS">Friends</option>
            <option value="SELF_ONLY">Only me</option>
          </select>
          {ttInfo?.locked_privacy && <p className="warn">Locked by the server (TikTok audit pending).</p>}
          {ttInfo?.method === 'UPLOAD' && <p className="warn">TikTok goes to the app inbox as a draft: finish it in TikTok within 24 h.</p>}
        </div>
      )}

      <button
        className="btn-primary big"
        disabled={!ok}
        onClick={() => onSubmit({ platforms, channels: chosen, when, title: title.trim(), caption, hashtags: normTags(tags), youtube_visibility: yt, tiktok_privacy: tt, draft, instagram_as: igAs })}
      >
        {draft === 'postiz' ? 'Approve & save as Postiz draft' : draft === 'platform' ? 'Approve & send as drafts' : when === 'now' ? 'Approve & post now' : 'Approve & schedule'}
      </button>
    </Sheet>
  );
}

const REASONS = ['Weak hook', 'Boring middle', 'Bad ending', 'Wrong cut / repeat', 'Captions wrong', 'Music / SFX', 'Framing', 'Off-brand', 'Too long', 'Duplicate'];

export function RejectSheet({ onClose, onSubmit }: { onClose: () => void; onSubmit: (reason: string) => void }) {
  const [text, setText] = useState('');
  return (
    <Sheet title="Reject. Why?" onClose={onClose}>
      <div className="chips">
        {REASONS.map((r) => (
          <button key={r} className="chip-btn" onClick={() => onSubmit(text.trim() ? `${r}: ${text.trim()}` : r)}>{r}</button>
        ))}
      </div>
      <div className="field">
        <label>Or say it in your words</label>
        <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="The hook is a question nobody asked…" />
      </div>
      <button className="btn-secondary big" disabled={!text.trim()} onClick={() => onSubmit(text.trim())}>Reject with note</button>
    </Sheet>
  );
}

const FIXES = ['Tighter hook', 'Cut the slow part', 'Fix a caption', 'Different music', 'Centre me', 'Better ending', 'Change the title'];

export function FixSheet({ onClose, onSubmit }: { onClose: () => void; onSubmit: (note: string) => void }) {
  const [text, setText] = useState('');
  return (
    <Sheet title="Send back to fix" onClose={onClose}>
      <div className="chips">
        {FIXES.map((r) => (
          <button key={r} className="chip-btn" onClick={() => setText((t) => (t ? `${t}. ${r}` : r))}>{r}</button>
        ))}
      </div>
      <div className="field">
        <label>What should change? (Claude reads this)</label>
        <textarea rows={4} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Start on 'Nobody tells you this' at 0:12, the caption at 0:29 says 'piece' not 'peace'…" />
      </div>
      <button className="btn-primary big" disabled={!text.trim()} onClick={() => onSubmit(text.trim())}>Send fix note</button>
    </Sheet>
  );
}
