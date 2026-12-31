import { errata } from './data/errata.ts';
import postsJson from './data/posts.json' with { type: 'json' };
import status from './data/status.json' with { type: 'json' };
import type { Erratum, Post } from './types.ts';

export const posts: Post[] = postsJson;
export const checkedOn: string = status.checkedOn;

const DAY = 86_400_000;
const time = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const daysBetween = (from: string, to: string) => Math.round((time(to) - time(from)) / DAY);

const byId = new Map(posts.map((post) => [post.id, post]));

export function articleOf(erratum: Erratum): Post {
  const post = byId.get(erratum.articleId);
  if (!post) throw new Error(`No article ${erratum.articleId} for ${erratum.slug}`);
  return post;
}

export const isStanding = (erratum: Erratum): boolean =>
  (status.standing as Record<string, boolean>)[erratum.slug] ?? false;

export const daysStood = (erratum: Erratum) => daysBetween(articleOf(erratum).publishedOn, erratum.caughtOn);

const first = posts[0]?.publishedOn ?? '2026-01-01';
export const axisStart = `${first.slice(0, 7)}-01`;
export const axisEnd = '2026-12-31';
const span = daysBetween(axisStart, axisEnd);

/** Position of a date on the year strip, 0 to 100. */
export const at = (date: string) => Math.round((daysBetween(axisStart, date) / span) * 10_000) / 100;

export const months = Array.from({ length: 13 - Number(axisStart.slice(5, 7)) }, (_, i) => {
  const month = String(Number(axisStart.slice(5, 7)) + i).padStart(2, '0');
  const date = `2026-${month}-01`;
  return { date, name: new Date(time(date)).toLocaleDateString('en', { month: 'short', timeZone: 'UTC' }) };
});

export const totals = {
  articles: posts.length,
  errors: errata.length,
  readers: new Set(errata.map((e) => e.reader)).size,
  silent: errata.filter((e) => e.silent).length,
  standing: errata.filter(isStanding).length,
};

export const longDate = (date: string) =>
  new Date(time(date)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
