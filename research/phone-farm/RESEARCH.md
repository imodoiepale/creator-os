# Cloud phone farm + WhatsApp Status (P9 research)

Date: 2026-12-01. Status: research and design only; build is the next phase.
Goal: a posting surface for **300 pieces/day** that Postiz's official APIs can't cover (extra accounts, WhatsApp Status, app-only features), without getting the accounts banned.

Prices below come from vendor pages and third-party reviews that disagree with each other; re-check before buying. Sources are at the end.

## 1. Options compared

| Option | What it is | Live view | Appium automation | Proxies | $/device/month | Ban risk | Verdict |
|---|---|---|---|---|---|---|---|
| **Redroid** | Android (AOSP) in a Docker container on our own Linux host | ws-scrcpy / scrcpy over ADB | Yes: ADB + UiAutomator2, full control | Per container (iptables/redsocks or per-app proxy); one residential/mobile IP each | Host only: a 32 GB bare-metal box (~$60–90/mo) runs ~10–15 devices → **~$5–9** + proxy | **High.** Emulator fingerprint (build props, no sensors, no SIM, x86/ARM translation) is detected by TikTok/IG | Use for WhatsApp/web-safe tasks and testing, not for TikTok/IG accounts |
| **Waydroid** | Android in an LXC container, needs Wayland session | Weston/VNC, scrcpy | Yes via ADB | Host-level | Same host cost as Redroid | High (same fingerprint problem) | Worse than Redroid for servers (desktop-oriented, needs a Wayland compositor); skip |
| **Genymotion Cloud (SaaS / AWS/GCP AMI)** | Commercial Android VMs on cloud | Browser player | Yes, first-class Appium support | Per-instance network config | ~$0.5/hr SaaS or AMI hourly → **$40–360** if always on | High (built for app QA, obvious emulator) | Great for QA, too expensive and too detectable for posting |
| **GeeLark** | Cloud phones (real-ARM Android) aimed at social multi-accounting | Browser, per phone | API + RPA flows; ADB on paid plans | Built-in or bring-your-own per phone | ~$0.007/min, $1.20/day cap (~$36) or **~$29.90 unlimited** | Medium: unique device fingerprints, but shared provider IP pools are a known flag | Best managed choice for TikTok/IG accounts |
| **DuoPlus** | Cloud phones, cheaper and more volume-priced | Browser | API + RPA; ADB | Bring your own per phone | **~$1.4–1.7 device + run time** (~$17 startup package) → ~$10–20 real | Medium | Cheapest managed option; quality reports vary, pilot first |
| **Multilogin (cloud phones)** | Antidetect browser vendor that added cloud phones | Browser | API; Selenium/Playwright for browser profiles | Built-in residential proxies | Plan-based; phones add-on (roughly $1–2/device-day class) | Medium | Strongest if we also need browser profiles; costliest per phone |

Plus per-device **mobile or residential proxy**: ~$5–15/mo for a sticky residential IP, ~$30–80/mo for a dedicated 4G/5G mobile IP. One IP per account, never shared across accounts of the same platform.

**Recommendation**
1. WhatsApp Status first: no phones needed (section 4).
2. Pilot **10 GeeLark + 10 DuoPlus phones** with sticky mobile proxies for TikTok/IG for 30 days; keep the one with fewer restrictions.
3. Run **Redroid** on our own host only for automation development, ws-scrcpy live view in the Command Center, and non-social tasks.
4. Post through official APIs (Postiz) wherever an account allows it; the farm is only for what APIs can't do.

## 2. Automation stack

- **Control:** Appium 2 + UiAutomator2 driver over ADB (Redroid/cloud-phone ADB endpoint). Flows written as small, versioned task plugins (`plugin_id`, `task_type`, `task_version`), the same pattern as IOS-Phone-Farm.
- **Live view:** ws-scrcpy (H.264 over WebSocket) embedded in the device detail sheet; cloud phone vendors give their own browser view, linked from the same sheet.
- **Human-like behaviour:** random dwell, scroll the feed before and after posting, varied caption timing, no fixed-second schedules (jitter ±15 min).
- **Upload path:** worker pushes the approved MP4 to the device (`adb push` to `/sdcard/DCIM`, media-scan), then the flow opens the app and posts with the approved caption.

## 3. ToS, ban risk and safe caps

Running many accounts through automation breaks TikTok's and Instagram's terms (both ban automated access and fake/inauthentic accounts). Rules for staying on the right side as far as we can:

- Only **accounts the client owns** for **its own brands**; no fake engagement, no follow/like bots, no buying accounts.
- AI content is **labelled** (TikTok AI-generated label, IG "Made with AI").
- Every post comes from the **approved queue**; the farm never generates or posts on its own.
- Clients sign off that they accept the account risk; we prefer official APIs whenever available.

| Platform | Warmup | Safe cap per account | Spacing |
|---|---|---|---|
| TikTok | 7–14 days of normal use (watch, like, follow niche) before first post | 3 posts/day (1–2 in week 1–2) | ≥ 2 h |
| Instagram Reels | 7 days warmup | 2–3/day | ≥ 3 h |
| YouTube Shorts | Via API (Postiz), no farm | 3/day | ≥ 2 h |
| WhatsApp Status | Number aged ≥ 2 weeks with real chats | ≤ 8/day | ≥ 10 min |

Other safety rules: one device = one account = one IP; never log the same account in on two devices; stop an account automatically on any "suspicious activity", captcha or reach drop > 50% vs its 14-day median (flag to WhatsApp, human resolves; we never solve captchas automatically).

## 4. WhatsApp Status multi-number (build first)

Pattern from Watulink-Status-Scheduler: **one Evolution API instance per owned number**.

- Each number is linked once by QR (shown in-app, P8), session stored in the instance volume.
- Posting calls Evolution `sendStatus` (`type: video|image|text`, `content` = R2 signed URL, `caption`, `allContacts: true` or a `statusJidList`).
- Scheduled from the same publish queue as Postiz: a `wa_status` channel per number in `accounts`.
- Caps enforced in the scheduler: ≤ 8 statuses/number/day, ≥ 10 min apart, quiet hours 22:00–07:00 local.
- Health: instance `connectionState` polled every 5 min; disconnected numbers pause and alert on WhatsApp.
- Cost: Evolution is self-hosted (~100–150 MB RAM per instance; 20 numbers fit on the existing VPS) + a SIM per number.
- Risk: unofficial WhatsApp Web protocol; numbers can be banned if they broadcast to people who never messaged them. Status only reaches saved contacts, which keeps this low.

## 5. Capacity maths for 300 pieces/day

| Channel | Accounts | Posts/account/day | Pieces/day |
|---|---|---|---|
| Official APIs via Postiz (YT, FB, LinkedIn, X, brand TikTok/IG) | 30 | 3 | 90 |
| WhatsApp Status | 15 numbers | 6 | 90 |
| Cloud-phone TikTok/IG accounts | 40 | 3 | 120 |
| **Total** | **85** | | **300** |

All-farm worst case (no APIs): 300 ÷ 3 = **100 accounts → 100 devices**.

| Option for the 40-device farm | Device | Proxy (sticky residential ~$8) | Monthly |
|---|---|---|---|
| GeeLark unlimited | 40 × $29.90 = $1,196 | $320 | **~$1,516** |
| DuoPlus (device + run time) | 40 × ~$15 = $600 | $320 | **~$920** |
| Redroid on 3–4 bare-metal hosts | ~$300 | $320 | **~$620** (highest ban risk) |
| 100-device worst case, DuoPlus | ~$1,500 | $800 | **~$2,300** |

Device time per post is ~3–5 min (open, scroll, upload, caption, post, scroll), so one device handles its 3 posts in < 20 min/day; the limit is accounts, not device time. On GeeLark's per-minute billing that is ~25 min × $0.007 ≈ $0.18/day per device, far below the $1.20 cap, so per-minute billing beats the unlimited plan if phones are only started for posting and warmup.

WhatsApp: 15 numbers × ~$5/mo SIM ≈ $75/mo, no device cost.

## 6. Table design (mirrors IOS-Phone-Farm's scheduler)

IOS-Phone-Farm uses a `scheduler` schema with `schedules`, `executions`, `execution_attempts`, `execution_logs`, `assets`, `pipeline_items` and a **pg-boss singleton queue per device** (`ios-device-<sha256(udid)[:20]>`, heartbeat 60 s). We keep that shape and add device/account identity:

```sql
create schema farm;

create table farm.devices (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('redroid','geelark','duoplus','multilogin','genymotion','physical')),
  provider_ref text not null,            -- vendor phone id / container name
  adb_url text,                          -- host:port when ADB is exposed
  live_view_url text,                    -- ws-scrcpy or vendor viewer
  proxy_id uuid,                         -- one sticky IP per device
  status text not null default 'active', -- active|paused|retired|broken
  created_at timestamptz not null default now(),
  unique (provider, provider_ref)
);

create table farm.accounts (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  platform text not null check (platform in ('tiktok','instagram','youtube','facebook','wa_status')),
  handle text not null,
  device_id uuid references farm.devices(id),     -- null for wa_status / API accounts
  evolution_instance text,                        -- wa_status only
  stage text not null default 'warmup',           -- warmup|active|cooldown|restricted|retired
  daily_cap int not null default 3,
  min_gap_minutes int not null default 120,
  warmup_started_at timestamptz,
  unique (platform, handle),
  unique (device_id, platform)                    -- one account per platform per device
);

-- = IOS-Phone-Farm scheduler.schedules, keyed by device
create table farm.schedules (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references farm.devices(id),
  account_id uuid references farm.accounts(id),
  plugin_id text not null, task_type text not null, task_version int not null, -- e.g. tiktok/post/3, tiktok/warmup/1
  payload jsonb not null,
  timing jsonb not null,                 -- once | daily windows with jitter
  status text not null default 'active', -- active|paused|completed|cancelled
  run_window_minutes int not null default 30,
  next_run_at timestamptz
);
create index on farm.schedules (status, next_run_at);

-- = scheduler.executions (the device_runs of the plan)
create table farm.device_runs (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid references farm.schedules(id) on delete set null,
  device_id uuid not null references farm.devices(id),
  account_id uuid references farm.accounts(id),
  piece_id uuid,                         -- approved piece being posted
  plugin_id text not null, task_type text not null, task_version int not null,
  payload jsonb not null,
  scheduled_for timestamptz not null, deadline_at timestamptz not null,
  status text not null default 'queued', -- queued|running|succeeded|failed|cancelled|skipped|stopped
  queue_job_id text, started_at timestamptz, finished_at timestamptz,
  error text, post_url text, screenshot_key text,
  unique (schedule_id, scheduled_for)
);
create index on farm.device_runs (device_id, status);

create table farm.device_run_attempts (run_id uuid references farm.device_runs(id) on delete cascade, attempt int, started_at timestamptz default now(), finished_at timestamptz, error text, primary key (run_id, attempt));
create table farm.device_run_logs (id bigint generated always as identity primary key, run_id uuid references farm.device_runs(id) on delete cascade, attempt int, line text, created_at timestamptz default now());
```

- **Queue:** pg-boss queue per device, `policy: 'singleton'`, heartbeat 60 s, the same `queueNameForDevice` hash. One task at a time per device; a stuck run is stopped at `deadline_at`.
- **Caps:** before enqueueing a post, the scheduler counts today's `succeeded` runs for the account and checks `min_gap_minutes`; over the cap it reschedules to the next window.
- **Warmup flows:** `task_type = 'warmup'` schedules (2–4 sessions/day, 10–20 min) until `stage` moves to `active` after the warmup days; posting tasks are refused for accounts in `warmup`, `cooldown` or `restricted`.
- **Publish queue link:** approved pieces with a farm or `wa_status` channel create `device_runs` (or Evolution calls) instead of Postiz posts; results write back to the piece's post record.

## Sources

- Phone-farm prior art: `IOS-Phone-Farm` (`src/database/schema.ts`, `src/scheduler/queue.ts`), local `phone farm/RESEARCH.md` (Appium + go-ios; Android far simpler than iOS), `Watulink-Status-Scheduler` (Evolution `sendStatus`).
- Redroid: https://github.com/remote-android/redroid-doc · Waydroid: https://docs.waydro.id · ws-scrcpy: https://github.com/NetrisTV/ws-scrcpy · Appium UiAutomator2: https://github.com/appium/appium-uiautomator2-driver
- Genymotion Cloud pricing: https://www.genymotion.com/pricing/
- GeeLark pricing: https://www.geelark.com/pricing/ ; comparison https://multilogin.com/blog/geelark-vs-duoplus-vs-multilogin/
- DuoPlus pricing: https://www.g2.com/products/duoplus/pricing ; https://pixelscan.net/blog/duoplus-cloud-phone-review/ ; https://www.coronium.io/blog/best-cloud-phone-providers
- Evolution API: https://doc.evolution-api.com
