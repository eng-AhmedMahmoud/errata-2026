import { bad, good, plain, type Run, type Step, type Version } from '../types.ts';

/** 19 Aug: the action fell back to a header the caller controls. */
export async function rateLimit(version: Version): Promise<Run> {
  const LIMIT = 5;
  const ATTEMPTS = 20;
  const used = new Map<string, number>();
  const allow = (key: string) => {
    const count = (used.get(key) ?? 0) + 1;
    used.set(key, count);
    return count <= LIMIT;
  };
  const keyFor = (headers: Headers) =>
    version === 'published'
      ? (headers.get('x-forwarded-for') ?? 'anon')
      : (headers.get('x-real-ip') ?? 'anon');

  let sent = 0;
  for (let i = 1; i <= ATTEMPTS; i++) {
    // The caller picks x-forwarded-for. x-real-ip stands for an address set by a proxy you trust.
    const headers = new Headers({ 'x-forwarded-for': `198.51.100.${i}`, 'x-real-ip': '203.0.113.9' });
    if (allow(keyFor(headers))) sent++;
  }
  const holds = sent === LIMIT;
  return {
    holds,
    verdict: holds ? `Limit of ${LIMIT} held.` : `Limit of ${LIMIT} let ${sent} messages through.`,
    steps: [
      plain(`One caller sends ${ATTEMPTS} messages, with a new x-forwarded-for value each time.`),
      plain(`The limiter creates ${used.size} bucket${used.size === 1 ? '' : 's'}.`),
      (holds ? good : bad)(`${sent} accepted, ${ATTEMPTS - sent} rejected.`),
    ],
  };
}

/** 31 Aug: the hook only sees errors that nobody caught. */
export async function errorHook(version: Version): Promise<Run> {
  const reports: string[] = [];
  const report = (error: unknown) => void reports.push((error as Error).message);

  const throwsRoute = async (): Promise<Response> => {
    throw new Error('orders: database timeout');
  };
  const catchesRoute = async (): Promise<Response> => {
    try {
      throw new Error('checkout: payment provider down');
    } catch (error) {
      if (version === 'corrected') report(error);
      return new Response('Something went wrong', { status: 500 });
    }
  };
  const serve = async (route: () => Promise<Response>) => {
    try {
      return await route();
    } catch (error) {
      report(error); // what onRequestError does
      return new Response(null, { status: 500 });
    }
  };

  const statuses = [(await serve(throwsRoute)).status, (await serve(catchesRoute)).status];
  const holds = reports.length === statuses.length;
  return {
    holds,
    verdict: holds ? 'Both failures were reported.' : 'Users saw two failures. The tracker saw one.',
    steps: [
      plain(`GET /orders throws: ${statuses[0]}`),
      plain(`GET /checkout catches its own error and answers: ${statuses[1]}`),
      ...reports.map((r) => good(`tracker received "${r}"`)),
      ...(holds ? [] : [bad('tracker never heard about checkout')]),
    ],
  };
}

/** 27 Sep: the effect depends on the pathname, and a pager only changes the search params. */
export async function routeFocus(version: Version): Promise<Run> {
  const steps: Step[] = [];
  let focused = 'body';
  let last: string | null = null;
  const dependency = (url: URL) => (version === 'published' ? url.pathname : url.pathname + url.search);
  const render = (href: string, pressed?: string) => {
    if (pressed) focused = 'body'; // the pressed link unmounts with the old content
    const next = dependency(new URL(href, 'https://example.com'));
    if (last !== null && last !== next) focused = 'main region';
    last = next;
  };

  render('/articles');
  render('/articles/focus', 'Focus article');
  steps.push(plain('Press a link to another route.'), good(`Focus is on: ${focused}`));
  render('/articles');
  render('/articles?page=2', 'Next page');
  const holds = focused !== 'body';
  steps.push(
    plain('Press "Next page". The path stays the same and the pager is replaced.'),
    (holds ? good : bad)(`Focus is on: ${focused}`),
  );
  return {
    holds,
    verdict: holds ? 'Focus moved to the new content both times.' : 'A keyboard user is back at the top of the page.',
    steps,
  };
}

/** 1 Nov: a compressing proxy weakens the ETag, so every save is refused. */
export async function weakEtag(version: Version): Promise<Run> {
  const product = { version: 7, price: 100 };
  const steps: Step[] = [];

  const get = () =>
    Response.json(product, { headers: { ETag: `"${product.version}"`, 'X-Version': String(product.version) } });

  // nginx turns a strong ETag into a weak one when it compresses the response
  const throughProxy = (response: Response) => {
    const headers = new Headers(response.headers);
    headers.set('ETag', `W/${headers.get('ETag')}`);
    return new Response(response.body, { status: response.status, headers });
  };

  const patch = (request: Request, price: number) => {
    const ifMatch = request.headers.get('if-match');
    if (!ifMatch) return new Response(null, { status: 428 });
    const expected =
      version === 'published'
        ? Number(ifMatch.replace(/^"|"$/g, ''))
        : Number(request.headers.get('x-version') ?? Number.NaN);
    if (!Number.isInteger(expected) || expected !== product.version) return new Response(null, { status: 412 });
    product.price = price;
    product.version++;
    return new Response(null, { status: 204 });
  };

  const page = throughProxy(get());
  const etag = page.headers.get('etag') ?? '';
  const save = (price: number) =>
    patch(
      new Request('https://example.com/api/products/1', {
        method: 'PATCH',
        headers: { 'If-Match': etag, 'X-Version': page.headers.get('x-version') ?? '' },
      }),
      price,
    ).status;

  steps.push(plain('The server sends ETag "7". The proxy compresses the response.'), plain(`The browser receives ${etag}`));
  const first = save(120);
  steps.push((first === 204 ? good : bad)(`Save, with nobody else editing: ${first}`));
  const second = save(130);
  steps.push((second === 412 ? good : bad)(`Save again from the same, now stale, page: ${second}`));

  const holds = first === 204 && second === 412;
  return {
    holds,
    verdict: holds ? 'The save works, and a stale one is still refused.' : 'Every save is refused as a conflict that never happened.',
    steps,
  };
}

/** What the two shell scripts in /hooks do. test/hook.test.ts checks this against real bash. */
export function hookExitCode(version: Version, path: string, jqInstalled: boolean): 0 | 2 {
  if (!jqInstalled) return version === 'published' ? 0 : 2;
  if (path.endsWith('.env.example')) return 0;
  return /\.env$|\.env\.|\.pem$|\.key$/.test(path) ? 2 : 0;
}

/** 25 Nov: without jq the path is empty, nothing matches, and the hook allows the read. */
export async function hookFailsOpen(version: Version): Promise<Run> {
  const steps: Step[] = [plain('Claude Code asks to read .env. Exit code 2 blocks, 0 allows.')];
  const codes = [true, false].map((jq) => {
    const code = hookExitCode(version, '.env', jq);
    steps.push((code === 2 ? good : bad)(`${jq ? 'jq installed' : 'jq missing'}: exit ${code}, ${code === 2 ? 'blocked' : 'allowed'}`));
    return code;
  });
  const holds = codes.every((code) => code === 2);
  return {
    holds,
    verdict: holds ? 'A broken guard blocks.' : 'On a laptop without jq, the guard is not there.',
    steps,
  };
}
