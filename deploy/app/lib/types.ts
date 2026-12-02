// Shapes shared by the API routes and the client.

export type Format = '9x16' | '16x9' | '4x5';

/** One carousel slide (pieces.slides.slides[]). Shape per deploy/schema.sql + optional extras. */
export interface Slide {
  n: number;
  text: string;                 // headline on the slide
  sub?: string;                 // optional supporting line(s)
  layout: SlideLayout;
  storyblocks_id?: string | number | null;
  image_query?: string;         // what the image should show (for search / re-pick)
  preview_url?: string | null;  // Storyblocks watermarked preview (drafts only)
  image_key?: string | null;    // licensed image in storage: pieces/<id>/img-<n>.jpg
  png_key?: string;             // rendered slide: pieces/<id>/slide-<n>.png
  dim?: number;                 // extra darkening QA applied so the text reads (0-0.45)
  art?: string;                 // DepthMe's own guide art (assets/depthme/art/<art>.jpg) when there is no Storyblocks image
}
export type SlideLayout = 'cover' | 'point' | 'quote' | 'list' | 'story' | 'split' | 'cta' | 'mood';
export const SLIDE_LAYOUTS: SlideLayout[] = ['cover', 'point', 'quote', 'list', 'story', 'split', 'cta', 'mood'];
export type ThemeId = 'dan' | 'depthme' | 'james';
export type SlideAspect = '4x5' | '3x4';
export interface Slides {
  storyline: string;            // storyline template id or one-line description
  series?: string;              // series kicker shown on the cover, e.g. "Lessons from the monastery"
  theme?: ThemeId;              // default from pieces.brand
  aspect?: SlideAspect;         // 4x5 = 1080x1350 (default), 3x4 = 1080x1440 (TikTok photo size)
  slides: Slide[];
  rendered_at?: string | null;
}
export type Platform = 'youtube' | 'instagram' | 'tiktok';
export type PieceStatus =
  | 'planned' | 'rendering' | 'qa_failed' | 'ready' | 'approved'
  | 'scheduled' | 'posted' | 'rejected' | 'fix_requested';

export interface Piece {
  id: string;
  brand: string;
  source_id: string;
  source_title: string;
  format: Format;
  recipe: string;
  title: string | null;
  hook: string | null;
  caption: string | null;
  hashtags: string[];
  duration_s: number | null;
  status: PieceStatus;
  platforms: string[];
  scheduled_at: string | null;
  postiz_post_ids: Record<string, PostRef> | null;
  slides: Slides | null;
  slot: number | null;          // DepthMe 10-a-day slot (brand_slots.slot)
  meta: PieceMeta | null;
  created_at: string;
  updated_at: string;
  reject_reason?: string | null;
  editor_state?: string | null;
  reviewed_by?: string | null;
  edited_by?: string | null;
  video_url: string | null;
  thumb_url: string | null;
  publish?: PublishInfo | null;
}

/** pieces.meta: what the planner chose, so post_metrics can be grouped by it. */
export interface PieceMeta { slot?: number; device?: string; hook_pattern?: string; trigger?: string; guide?: string; [k: string]: unknown }

export interface PostRef {
  postId: string;
  integration: string;
  platform?: Platform;          // key is "<brand>:<platform>" (older rows: just "<platform>")
  brand?: string;
  state?: 'QUEUE' | 'PUBLISHED' | 'ERROR' | 'DRAFT';
  releaseURL?: string;
  error?: string | null;
  publishDate?: string;
}

export interface PublishInfo {
  job_id: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  attempts: number;
  error: string | null;
  next_try_at: string | null;
  when: 'now' | 'slot';
  /** the publisher moved it to a later day because an account hit its platform_caps.per_day */
  rolled?: { from: string; to: string; reason: string } | null;
}

/** A brand's daily slate: slots approved for one day (the "x/10 approved for tomorrow" strip). */
export interface DailySlate {
  brand: string;
  day: string;                  // YYYY-MM-DD in the slots' time zone
  tz: string;
  total: number;                // active slots
  approved: number;             // slots with an approved / scheduled / posted piece that day
  slots: { slot: number; time: string; format: string; recipe: string; platforms: string[]; state: 'open' | 'ready' | 'approved' | 'scheduled' | 'posted' }[];
}
/** Per-account daily caps (platform_caps) with today's use. */
export interface CapUse { brand: string; platform: Platform; per_day: number; today: number; tomorrow: number }

export interface Stats {
  ready: number;
  ready_9x16: number;
  ready_16x9: number;
  ready_4x5: number;
  approved: number;
  scheduled: number;
  posted: number;
  failed: number;
  qa_failed: number;
  sources: { id: string; title: string; ready: number }[];
  daily?: DailySlate[];
  caps?: CapUse[];
}

export interface ApproveBody {
  platforms: Platform[];
  /** channel keys "<brand>:<platform>" (e.g. dan:youtube, depthme:instagram); platforms is derived */
  channels?: string[];
  when: 'now' | 'slot';
  title: string;
  caption: string;
  hashtags: string[];
  youtube_visibility: 'public' | 'unlisted' | 'private';
  tiktok_privacy: 'PUBLIC_TO_EVERYONE' | 'MUTUAL_FOLLOW_FRIENDS' | 'FOLLOWER_OF_CREATOR' | 'SELF_ONLY';
  /** 'publish' (default) | 'postiz' = a Postiz draft, nothing reaches a platform | 'platform' = TikTok inbox draft,
   *  YouTube private upload, Instagram as a Postiz draft (Instagram has no drafts API). */
  draft?: 'publish' | 'postiz' | 'platform';
  /** Instagram for a video: 'post' (default, a Reel), 'story', or 'both' (a Reel and a Story). */
  instagram_as?: 'post' | 'story' | 'both';
}

export interface UndoToken {
  piece_id: string;
  feedback_id: number;
  job_id: string | null;
  snapshot: { title: string | null; caption: string | null; hashtags: string[] };
  /** approve only: when it will go out (slot pieces, "now") and whether a daily cap moved it */
  scheduled_at?: string | null;
  rolled?: PublishInfo['rolled'];
}

/** Hashtags are stored in pieces.hashtags without the leading '#'. */
export function normTags(input: string[] | string): string[] {
  const arr = Array.isArray(input) ? input : input.split(/[\s,]+/);
  const out: string[] = [];
  for (const t of arr) {
    const s = t.trim().replace(/^#+/, '');
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

/** Platform of a postiz_post_ids entry (new keys are "<brand>:<platform>"). */
export const refPlatform = (key: string, ref: PostRef): Platform => (ref.platform || (key.split(':').pop() as Platform));
