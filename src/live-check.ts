import type { Issue } from './shared/issue.ts';
import { date, list, malformed, record } from './shared/read.ts';
import { takenStatus, type Mention, type TakenStatus } from './shared/taken.ts';

type UncheckedReason = 'rate-limited' | 'not-found' | 'unreachable';

export type LiveCheck =
  | { checked: true; status: TakenStatus }
  | { checked: false; reason: UncheckedReason };

const TIMEOUT_MS = 15_000;

class CheckError extends Error {
  readonly reason: UncheckedReason;

  constructor(reason: UncheckedReason) {
    super(reason);
    this.reason = reason;
  }
}

function failureReason(status: number): UncheckedReason {
  if (status === 403 || status === 429) return 'rate-limited';
  return status === 404 || status === 410 ? 'not-found' : 'unreachable';
}

async function request(url: string, fetcher: typeof fetch): Promise<Response> {
  const response = await fetcher(url, {
    headers: { accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new CheckError(failureReason(response.status));
  return response;
}

function parseState(value: unknown): 'open' | 'closed' {
  return value === 'open' || value === 'closed' ? value : malformed();
}

function parseMentions(value: unknown): Mention[] {
  return list(value).flatMap((item) => {
    const event = record(item);
    if (event.event !== 'cross-referenced') return [];

    const source = record(record(event.source).issue);
    if (source.pull_request === undefined) return [];

    const merged = typeof record(source.pull_request).merged_at === 'string';
    return [{ state: merged ? 'merged' : parseState(source.state), updatedAt: date(source.updated_at) }];
  });
}

async function fetchMentions(issuePath: string, fetcher: typeof fetch): Promise<Mention[]> {
  const mentions: Mention[] = [];

  for (let page = 1; ; page += 1) {
    const response = await request(
      `${issuePath}/timeline?per_page=100&page=${String(page)}`,
      fetcher,
    );
    mentions.push(...parseMentions(await response.json()));
    if (!response.headers.get('link')?.includes('rel="next"')) return mentions;
  }
}

async function liveStatus(issue: Issue, now: Date, fetcher: typeof fetch): Promise<TakenStatus> {
  const issuePath = `https://api.github.com/repos/${issue.repo}/issues/${String(issue.number)}`;
  const response = await request(issuePath, fetcher);
  const details = record(await response.json());
  const activity = {
    closed: parseState(details.state) === 'closed',
    assigned: list(details.assignees).length > 0,
    pullRequests: [],
  };

  const status = takenStatus(activity, now);
  if (status.taken) return status;

  return takenStatus({ ...activity, pullRequests: await fetchMentions(issuePath, fetcher) }, now);
}

export async function checkIssue(
  issue: Issue,
  now: Date,
  fetcher: typeof fetch,
): Promise<LiveCheck> {
  try {
    return { checked: true, status: await liveStatus(issue, now, fetcher) };
  } catch (error) {
    return { checked: false, reason: error instanceof CheckError ? error.reason : 'unreachable' };
  }
}
