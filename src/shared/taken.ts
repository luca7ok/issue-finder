export interface Mention {
  state: 'open' | 'closed' | 'merged';
  updatedAt: string;
}

export interface IssueActivity {
  closed: boolean;
  assigned: boolean;
  pullRequests: Mention[];
}

export type TakenStatus =
  | { taken: true; reason: 'closed' | 'assigned' | 'merged-pr' | 'open-pr' }
  | { taken: false; stalePullRequest: boolean };

const ACTIVE_DAYS = 30;
const DAY_MS = 86_400_000;

export function takenStatus(activity: IssueActivity, now: Date): TakenStatus {
  if (activity.closed) return { taken: true, reason: 'closed' };
  if (activity.assigned) return { taken: true, reason: 'assigned' };

  const { pullRequests } = activity;
  if (pullRequests.some((pr) => pr.state === 'merged')) return { taken: true, reason: 'merged-pr' };

  const open = pullRequests.filter((pr) => pr.state === 'open');
  const cutoff = now.getTime() - ACTIVE_DAYS * DAY_MS;
  if (open.some((pr) => Date.parse(pr.updatedAt) >= cutoff)) {
    return { taken: true, reason: 'open-pr' };
  }

  return { taken: false, stalePullRequest: open.length > 0 };
}
