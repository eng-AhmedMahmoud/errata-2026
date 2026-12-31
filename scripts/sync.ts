// Refreshes src/data from DEV's public API. No key needed.
import { writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { errata } from '../src/data/errata.ts';
import type { Post } from '../src/types.ts';

const USER = 'ahmed_mahmoud360';

async function get<T>(path: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`https://dev.to/api${path}`, { headers: { 'User-Agent': 'errata-2026' } });
    if (response.ok) return (await response.json()) as T;
    if (attempt === 5) throw new Error(`${path}: HTTP ${response.status}`);
    await sleep(3000 * attempt);
  }
}

const save = (name: string, data: unknown) =>
  writeFile(new URL(`../src/data/${name}`, import.meta.url), `${JSON.stringify(data, null, 2)}\n`);

type Article = { id: number; title: string; url: string; published_at: string };
const articles: Article[] = [];
for (let page = 1; ; page++) {
  const batch = await get<Article[]>(`/articles?username=${USER}&per_page=100&page=${page}`);
  articles.push(...batch);
  if (batch.length < 100) break;
}
const posts: Post[] = articles
  .filter((a) => a.published_at.startsWith('2026'))
  .map((a) => ({ id: a.id, title: a.title, url: a.url, publishedOn: a.published_at.slice(0, 10) }))
  .sort((a, b) => a.publishedOn.localeCompare(b.publishedOn) || a.id - b.id);
await save('posts.json', posts);

const standing: Record<string, boolean> = {};
for (const erratum of errata) {
  const { body_markdown } = await get<{ body_markdown: string }>(`/articles/${erratum.articleId}`);
  standing[erratum.slug] = body_markdown.includes(erratum.quote);
  await sleep(500);
}
await save('status.json', { checkedOn: new Date().toISOString().slice(0, 10), standing });
console.log(`${posts.length} articles; ${Object.values(standing).filter(Boolean).length} of ${errata.length} quotes still live`);
