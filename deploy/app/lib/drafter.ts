import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { STORYLINES, storylineById } from './storylines';
import type { Slides } from './types';
import { hermesChat, hermesConfigured } from './hermes';
import { BRANDS, type Brand } from './brands';
import { anthropicUsd, recordUsage } from './usage';

// Claude drafts a carousel to a storyline template, in Dan's voice, following the research rules in
// research/CAROUSEL_STORYTELLING.md. Uses ANTHROPIC_API_KEY from deploy/.env (server only).

const DraftSchema = z.object({
  title: z.string().describe('internal title, 3-10 words'),
  hook: z.string().describe('the cover line, max 12 words'),
  series: z.string().describe('short series kicker shown above the cover, e.g. "Lessons from the monastery"'),
  caption: z.string().describe('Instagram caption in Dan\'s voice: first line restates the hook, 2-5 short lines, ends with a save/comment prompt'),
  hashtags: z.array(z.string()).describe('3-5 specific niche hashtags without # (Instagram allows 5 at most)'),
  slides: z.array(
    z.object({
      layout: z.enum(['cover', 'point', 'quote', 'list', 'story', 'split', 'cta', 'mood']),
      text: z.string().describe('main line on the slide; wrap 1-3 key words in *asterisks* to make them yellow; for split slides this is the INSTEAD OF line'),
      sub: z.string().describe('supporting line(s); for list slides one item per line; for split slides the TRY line; for quote slides the attribution; empty string if none'),
      image_query: z.string().describe('2-5 word stock photo search for the background (no text, no faces of famous people)'),
    }),
  ),
});
export type Draft = z.infer<typeof DraftSchema>;

let rulesCache: string | null = null;
async function rules(): Promise<string> {
  if (rulesCache !== null) return rulesCache;
  try {
    const t = await readFile(path.join(process.cwd(), 'research', 'CAROUSEL_STORYTELLING.md'), 'utf8');
    rulesCache = t.slice(0, 30_000);
  } catch {
    rulesCache = '';
  }
  return rulesCache;
}

export interface DraftOpts { storyline: string; brief: string; slideCount?: number; brand?: Brand }

const note = (b?: Brand) => (b && BRANDS[b]?.drafterNote?.replace('{handle}', BRANDS[b].handle)) || '';
const brandNote = (b?: Brand) => (note(b) ? `\n\n${note(b)}` : '');

const SYSTEM = `You write Instagram and TikTok carousel posts for Dan Mejia, a former Buddhist monk turned creator (meditation, Buddhist wisdom, perception, monk life, travel lessons) and founder of the meditation app DepthMe.
Voice: warm, direct, plain words, short sentences, no clichés, no emojis on slides, no hashtags on slides. Never invent facts about Dan's life beyond what the brief gives; when unsure, write the lesson, not a fake anecdote. Never mention MIT or any instructor training.
Slides are 1080x1350 with big text over a photo: respect the word limits; one idea per slide; 7-10 slides, never more than 10, never padded; slide 1 must stop the scroll on its own and must not give away the payoff; slide 2 must re-hook on its own; pay off on the second-to-last slide; the last slide asks for one action. Every carousel needs a save trigger or a send trigger.`;

export const drafterAvailable = () => !!process.env.ANTHROPIC_API_KEY || hermesConfigured();

/** Claude (ANTHROPIC_API_KEY) when set, otherwise Hermes on the VPS. */
export async function draftCarousel(opts: DraftOpts): Promise<Draft> {
  if (!process.env.ANTHROPIC_API_KEY && hermesConfigured()) return draftViaHermes(opts);
  const sl = storylineById(opts.storyline) || STORYLINES[0];
  const plan = sl.slides.map((s, i) => `${i + 1}. [${s.layout}] ${s.job} (max ${s.maxWords} words)`).join('\n');
  const client = new Anthropic();
  const res = await client.beta.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'high', format: betaZodOutputFormat(DraftSchema) },
    system: [{ type: 'text', text: `${SYSTEM}\n\n<research_rules>\n${await rules()}\n</research_rules>`, cache_control: { type: 'ephemeral' } }, ...(note(opts.brand) ? [{ type: 'text' as const, text: note(opts.brand) }] : [])],
    messages: [
      {
        role: 'user',
        content: `Storyline: ${sl.name}. ${sl.pitch}\nSlide plan:\n${plan}\nHook formulas that work: ${sl.hookFormulas.join(' | ')}\nCTA idea: ${sl.cta}\n${opts.slideCount ? `Use exactly ${opts.slideCount} slides.` : 'Follow the slide plan; add or drop point slides only if the brief needs it (5-10 slides total).'}\n\nBrief (topic, notes or transcript excerpt):\n${opts.brief.slice(0, 20_000)}`,
      },
    ],
  });
  void recordUsage({
    provider: 'anthropic', kind: 'draft', model: res.model, brand: opts.brand,
    tokens_in: (res.usage.input_tokens || 0) + (res.usage.cache_creation_input_tokens || 0), tokens_out: res.usage.output_tokens,
    cached_tokens: res.usage.cache_read_input_tokens || 0, usd: anthropicUsd(res.model, res.usage), est: true,
  });
  if (res.stop_reason === 'refusal') throw new Error('Claude declined this brief. Rephrase it and try again.');
  const out = res.parsed_output;
  if (!out) throw new Error('Claude returned no draft');
  return out;
}

export function draftToSlides(d: Draft, storyline: string): Slides {
  return {
    storyline,
    series: d.series,
    slides: d.slides.map((s, i) => ({ n: i + 1, layout: s.layout, text: s.text, sub: s.sub || undefined, image_query: s.image_query })),
  };
}

function userPrompt(opts: DraftOpts): string {
  const sl = storylineById(opts.storyline) || STORYLINES[0];
  const plan = sl.slides.map((s, i) => `${i + 1}. [${s.layout}] ${s.job} (max ${s.maxWords} words)`).join('\n');
  return `Storyline: ${sl.name}. ${sl.pitch}\nSlide plan:\n${plan}\nHook formulas that work: ${sl.hookFormulas.join(' | ')}\nCTA idea: ${sl.cta}\n${opts.slideCount ? `Use exactly ${opts.slideCount} slides.` : 'Follow the slide plan; 5-10 slides total.'}\n\nBrief:\n${opts.brief.slice(0, 20_000)}`;
}

/** Hermes has no structured-output mode here: ask for JSON only, validate with the same schema, retry once. */
async function draftViaHermes(opts: DraftOpts): Promise<Draft> {
  const shape = '{"title": str, "hook": str, "series": str, "caption": str, "hashtags": [str, 3-5, no #], "slides": [{"layout": "cover|point|quote|list|story|split|cta|mood", "text": str, "sub": str, "image_query": str}]}';
  const messages = [
    { role: 'system' as const, content: `${SYSTEM}${brandNote(opts.brand)}\n\n<research_rules>\n${(await rules()).slice(0, 12_000)}\n</research_rules>\n\nReply with ONE JSON object only, no prose, no code fence, exactly this shape: ${shape}. In "text", wrap 1-3 key words in *asterisks* for yellow.` },
    { role: 'user' as const, content: userPrompt(opts) },
  ];
  let last = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await hermesChat(attempt ? [...messages, { role: 'assistant', content: last }, { role: 'user', content: 'That was not valid JSON in the required shape. Reply with the JSON object only.' }] : messages, undefined, 180_000, { kind: 'draft', brand: opts.brand });
    last = reply;
    const s = reply.indexOf('{');
    const e = reply.lastIndexOf('}');
    if (s < 0 || e <= s) continue;
    try {
      const parsed = DraftSchema.safeParse(JSON.parse(reply.slice(s, e + 1)));
      if (parsed.success) return parsed.data;
    } catch {}
  }
  throw new Error('Hermes did not return a usable draft. Try again or use a blank template.');
}
