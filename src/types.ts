export type Version = 'published' | 'corrected';

export interface Step {
  text: string;
  tone: 'plain' | 'good' | 'bad';
}

export interface Run {
  /** Did the code do what the article promised? */
  holds: boolean;
  verdict: string;
  steps: Step[];
}

/** The small part of PGlite the benches use, so they run the same in Node and the browser. */
export interface Sql {
  query<T>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(text: string): Promise<unknown>;
}

export interface Erratum {
  slug: string;
  articleId: number;
  title: string;
  /** Exact text of the article, in its original Markdown. */
  quote: string;
  /** The part of the quote that is wrong. */
  wrong: string;
  isCode: boolean;
  reader: string;
  commentId: string;
  caughtOn: string;
  correction: string;
  fix: string;
  /** Does the failure happen without an error, a log line or a red test? */
  silent: boolean;
  runs: 'postgres' | 'function' | 'model';
  runsNote: string;
}

export interface Post {
  id: number;
  title: string;
  url: string;
  publishedOn: string;
}

export const plain = (text: string): Step => ({ text, tone: 'plain' });
export const good = (text: string): Step => ({ text, tone: 'good' });
export const bad = (text: string): Step => ({ text, tone: 'bad' });
