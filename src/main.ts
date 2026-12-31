import './style.css';
import { errata } from './data/errata.ts';
import type { Run, Sql, Version } from './types.ts';

let database: Promise<Sql> | undefined;
const openDb = () => {
  database ??= import('@electric-sql/pglite').then(({ PGlite }) => PGlite.create());
  database.catch(() => (database = undefined)); // let the next click try again
  return database;
};

// Benches share one database, so they take turns.
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
  const result = queue.then(job);
  queue = result.catch(() => {});
  return result;
};

const element = (tag: string, text: string, className = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
};

function show(output: HTMLElement, version: Version, run: Run) {
  const list = document.createElement('ol');
  list.append(...run.steps.map((step) => element('li', step.text, step.tone)));
  output.replaceChildren(
    element('p', `${version === 'published' ? 'As published' : 'Corrected'}: ${run.verdict}`, `verdict ${run.holds ? 'good' : 'bad'}`),
    list,
  );
}

for (const { slug, runs } of errata) {
  const article = document.getElementById(slug);
  const output = article?.querySelector<HTMLElement>('.output');
  if (!article || !output) continue;
  const buttons = [...article.querySelectorAll<HTMLButtonElement>('button[data-version]')];

  for (const button of buttons) {
    button.addEventListener('click', async () => {
      if (output.getAttribute('aria-busy') === 'true') return;
      const version = button.dataset.version as Version;
      output.setAttribute('aria-busy', 'true');
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      if (runs === 'postgres') output.replaceChildren(element('p', 'Starting Postgres in your browser. The first run downloads it.'));
      try {
        const { benches } = await import('./benches/index.ts');
        const bench = benches[slug];
        if (!bench) throw new Error(`No bench for ${slug}`);
        show(output, version, await inTurn(() => bench(version, openDb)));
      } catch (error) {
        console.error(error);
        output.replaceChildren(element('p', 'This run did not finish. Check your connection and press the button again.', 'verdict bad'));
      } finally {
        output.removeAttribute('aria-busy');
      }
    });
  }
}
