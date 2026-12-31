/** What Enma reads from outside her own notes: public news, a channel's public view counts, and an optional list of leads. No AI in here. */
import fs from 'node:fs';
import path from 'node:path';

const HOUR = 3600e3;
const google = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:3d')}&hl=en-US&gl=US&ceid=US:en`;
const FEEDS = [ // general topics only: nothing personal goes into these addresses
  ['AI', google('artificial intelligence')], ['AI', 'https://techcrunch.com/category/artificial-intelligence/feed/'],
  ['World', 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en'],
  ['Tech', 'https://www.theverge.com/rss/index.xml'], ['Tech', 'https://feeds.bbci.co.uk/news/technology/rss.xml'], ['Tech', 'https://hnrss.org/frontpage?points=150'],
  ['Science', 'https://www.sciencedaily.com/rss/top.xml'],
];
const plain = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ')
  .replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => { const c = parseInt(n, x ? 16 : 10); return c < 0x110000 ? String.fromCodePoint(c) : ''; })
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const tag = (x, name) => plain(x.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))?.[1]);
async function get(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (news reader)' } });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r.text();
}

export async function headlines() {
  const got = await Promise.allSettled(FEEDS.map(async ([about, url]) => (await get(url)).match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)?.slice(0, 22).map((x) => {
    let title = tag(x, 'title'); const source = tag(x, 'source') || new URL(url).host.replace(/^(www|feeds)\./, '');
    if (title.endsWith(' - ' + source)) title = title.slice(0, -source.length - 3);
    return { about, title: title.slice(0, 180), source, link: tag(x, 'link') || plain(x.match(/<link[^>]*href="([^"]+)"/)?.[1]), at: Date.parse(tag(x, 'pubDate') || tag(x, 'published') || tag(x, 'updated')) || 0 };
  }) || []));
  if (got.every((g) => g.status === 'rejected')) throw new Error('The news could not be reached. Are you online?');
  const seen = new Set();
  return got.flatMap((g) => g.value || []).filter((h) => h.title && /^https:\/\//.test(h.link) && h.at > Date.now() - 96 * HOUR)
    .filter((h) => { const k = h.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 50); return !seen.has(k) && seen.add(k); });
}

export async function videos(channel) {
  // Each public list holds 15: newest of all, newest films, newest Shorts, most viewed films, most viewed Shorts.
  const lists = await Promise.allSettled(['channel_id=' + channel, ...['UULF', 'UUSH', 'UULP', 'UUPS'].map((p) => 'playlist_id=' + p + channel.slice(2))].map((q) => get('https://www.youtube.com/feeds/videos.xml?' + q)));
  const all = lists.flatMap((l) => (l.status === 'fulfilled' ? entries(l.value) : []));
  if (!all.length) throw new Error('YouTube could not be reached.');
  const best = new Map(); for (const v of all) if (!best.has(v.link) || best.get(v.link).views < v.views) best.set(v.link, v);
  return [...best.values()].sort((a, b) => b.at - a.at);
}
function entries(xml) {
  return (xml.match(/<entry>[\s\S]*?<\/entry>/g) || []).map((x) => {
    const link = plain(x.match(/<link[^>]*href="([^"]+)"/)?.[1]), at = Date.parse(tag(x, 'published'));
    return { title: tag(x, 'title'), link, at, short: link.includes('/shorts/'), views: +(x.match(/views="(\d+)"/)?.[1] || 0) };
  }).filter((v) => v.title);
}

/** New leads from a scout report (data/scout.md), best first. */
export function scoutLeads(file, days = 14) {
  let text; try { text = fs.readFileSync(file, 'utf8'); } catch { return []; }
  const out = new Map();
  for (const pass of text.split(/\r?\n(?=## Pass )/)) {
    const d = pass.match(/^## Pass .*?(\d{4}-\d\d-\d\d) (\d\d:\d\d)/); const at = d ? Date.parse(`${d[1]}T${d[2]}`) : 0;
    if (at < Date.now() - days * 24 * HOUR) continue;
    for (const b of pass.split(/\r?\n(?=### \d+\. )/).slice(1)) {
      const h = b.match(/^### \d+\. \[\w+ (\d+)\/10\] (.+?)(?: \(([^()]*)\))?\s*$/m); if (!h) continue;
      const lead = { name: h[2].trim(), score: +h[1], country: (h[3] || '').split(',')[0], at, product: b.match(/\*\*Product:\*\* (.+)/)?.[1].trim() || '', why: b.match(/\*\*Why:\*\* (.+)/)?.[1].trim() || '',
        link: b.match(/\*\*Post Link:\*\* (https:\/\/\S+)/)?.[1] || '', comment: b.match(/```text\r?\n([\s\S]*?)```/)?.[1].trim() || '' };
      const key = lead.name.toLowerCase(); if (!out.has(key) || out.get(key).at < at) out.set(key, lead);
    }
  }
  return [...out.values()].sort((a, b) => b.score - a.score || b.at - a.at);
}
