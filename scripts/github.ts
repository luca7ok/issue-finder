import type { Candidate } from '../src/shared/pool.ts';
import type { Mention } from '../src/shared/taken.ts';
import { isCount, isDateString, isRecord } from '../src/shared/validate.ts';

export interface GitHubOptions {
  fetch: typeof fetch;
  token: string;
  wait: (milliseconds: number) => Promise<unknown>;
}

interface Page {
  candidates: Candidate[];
  oldest: string | undefined;
  next: string | null;
}

const TIMEOUT_MS = 30_000;
const ATTEMPTS = 3;
const RETRY_MS = 2_000;

const QUERY = `
query ($owner: String!, $name: String!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    issues(first: 50, after: $cursor, states: OPEN, orderBy: { field: CREATED_AT, direction: DESC }) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number
        title
        bodyText
        createdAt
        comments { totalCount }
        assignees { totalCount }
        labels(first: 30) { nodes { name } }
        timelineItems(first: 100, itemTypes: [CROSS_REFERENCED_EVENT]) {
          pageInfo { hasNextPage }
          nodes {
            ... on CrossReferencedEvent {
              source { ... on PullRequest { state updatedAt } }
            }
          }
        }
      }
    }
  }
}`;

function malformed(): never {
  throw new Error('unexpected response from GitHub');
}

function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : malformed();
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : malformed();
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : malformed();
}

function count(value: unknown): number {
  return isCount(value) ? value : malformed();
}

function flag(value: unknown): boolean {
  return typeof value === 'boolean' ? value : malformed();
}

function date(value: unknown): string {
  return isDateString(value) ? value : malformed();
}

const STATES: Record<string, Mention['state']> = {
  OPEN: 'open',
  CLOSED: 'closed',
  MERGED: 'merged',
};

function mentions(value: unknown): Mention[] {
  return list(value).flatMap((event) => {
    const { source } = record(event);
    if (source === null) return [];

    const { state, updatedAt } = record(source);
    if (state === undefined) return [];

    return [{ state: STATES[text(state)] ?? malformed(), updatedAt: date(updatedAt) }];
  });
}

function parsePage(value: unknown): Page {
  const issues = record(record(record(record(value).data).repository).issues);
  const pageInfo = record(issues.pageInfo);
  let oldest: string | undefined;

  const candidates = list(issues.nodes).flatMap((node) => {
    const issue = record(node);
    const timeline = record(issue.timelineItems);
    const createdAt = date(issue.createdAt);
    oldest = createdAt;

    const candidate: Candidate = {
      number: count(issue.number),
      title: text(issue.title),
      body: text(issue.bodyText),
      createdAt,
      comments: count(record(issue.comments).totalCount),
      labels: list(record(issue.labels).nodes).map((label) => text(record(label).name)),
      closed: false,
      assigned: count(record(issue.assignees).totalCount) > 0,
      pullRequests: mentions(timeline.nodes),
    };

    return flag(record(timeline.pageInfo).hasNextPage) ? [] : [candidate];
  });

  return {
    candidates,
    oldest,
    next: flag(pageInfo.hasNextPage) ? text(pageInfo.endCursor) : null,
  };
}

function retryDelay(response: Response | undefined, attempt: number): number | undefined {
  const backoff = RETRY_MS * attempt;
  if (response === undefined || response.status >= 500) return backoff;

  const seconds = Number(response.headers.get('retry-after') ?? NaN);
  if (response.status !== 403 && response.status !== 429) return undefined;

  return Number.isFinite(seconds) ? seconds * 1000 : undefined;
}

async function request(body: string, options: GitHubOptions): Promise<unknown> {
  for (let attempt = 1; ; attempt += 1) {
    let response: Response | undefined;
    let failure: unknown;

    try {
      response = await options.fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: { authorization: `Bearer ${options.token}`, 'user-agent': 'issue-finder' },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return await response.json();
      failure = new Error(`GitHub answered ${String(response.status)}`);
    } catch (error) {
      response = undefined;
      failure = error;
    }

    const delay = retryDelay(response, attempt);
    if (delay === undefined || attempt === ATTEMPTS) throw failure;
    await options.wait(delay);
  }
}

export async function fetchCandidates(
  repo: string,
  since: Date,
  options: GitHubOptions,
): Promise<Candidate[]> {
  const [owner, name] = repo.split('/');
  const candidates: Candidate[] = [];
  let cursor: string | null = null;

  do {
    const variables = { owner, name, cursor };
    const body = await request(JSON.stringify({ query: QUERY, variables }), options);

    const errors = isRecord(body) ? body.errors : undefined;
    if (Array.isArray(errors) && errors.length > 0) {
      throw new Error(text(record(errors[0]).message));
    }

    const page = parsePage(body);
    candidates.push(...page.candidates);
    const reachedOld = page.oldest !== undefined && Date.parse(page.oldest) < since.getTime();
    cursor = reachedOld ? null : page.next;
  } while (cursor !== null);

  return candidates;
}
