import { hermesChat, hermesConfigured } from '@/lib/hermes';
import { BLOCKED_MESSAGE, guardInput } from '@/lib/promptguard';
import { currentUser } from '@/lib/sessions';

// POST {message, session} -> Hermes reply. Server-side proxy: HERMES_API_KEY never reaches the browser.
export const dynamic = 'force-dynamic';
export const maxDuration = 180;

const CONTEXT = `You are Hermes, answering Dan Mejia's team inside the Autopilot swipe app (a phone). They review Shorts, long-form videos and carousels, approve them to Postiz, and read growth in Insights. Answer briefly, in plain words, phone-sized (short paragraphs, no wide tables). You can read the autopilot database (pieces, feedback, jobs, post_metrics, account_metrics, conversions). Never post, approve or change anything yourself from this chat; say what to tap in the app instead.`;

export async function GET() {
  return Response.json({ ok: hermesConfigured() });
}

export async function POST(req: Request) {
  if (!hermesConfigured()) return Response.json({ error: 'Hermes is not connected (HERMES_API_URL / HERMES_API_KEY on the server)' }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as { message?: string; session?: string; first?: boolean };
  const message = String(b.message || '').trim().slice(0, 4000);
  if (!message) return Response.json({ error: 'empty message' }, { status: 400 });
  if (!(await guardInput(message, 'hermes-chat', await currentUser())).ok) return Response.json({ error: BLOCKED_MESSAGE }, { status: 422 });
  const session = /^[a-zA-Z0-9_-]{8,64}$/.test(b.session || '') ? b.session : undefined;
  try {
    const reply = await hermesChat([...(b.first ? [{ role: 'system' as const, content: CONTEXT }] : []), { role: 'user', content: message }], session);
    return Response.json({ reply: reply || '(no answer)' });
  } catch (e) {
    console.log('[hermes]', (e as Error).message.slice(0, 200));
    return Response.json({ error: 'Hermes did not answer. Try again in a moment.' }, { status: 502 });
  }
}
