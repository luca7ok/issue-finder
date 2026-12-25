import projectList from '../projects.json';
import { formatAge } from './age.ts';
import { element } from './dom.ts';
import { checkIssue, type LiveCheck } from './live-check.ts';
import { matchesFilters, NO_FILTERS, pickIssue, projectOptions, type Filters } from './pick.ts';
import { parseIssuePool, type Issue, type IssuePool } from './shared/issue.ts';
import { LANGUAGES, parseProjects } from './shared/project.ts';
import type { TakenStatus } from './shared/taken.ts';
import {
  availableIssues,
  listIssue,
  loadUserData,
  skipIssue,
  storeUserData,
  type UserData,
} from './user-data.ts';
import './style.css';

const companySelect = element('company', HTMLSelectElement);
const projectSelect = element('project', HTMLSelectElement);
const languageSelect = element('language', HTMLSelectElement);
const beginnerToggle = element('beginner-only', HTMLInputElement);
const card = element('card', HTMLElement);
const message = element('message', HTMLElement);
const messageText = element('message-text', HTMLElement);
const clearButton = element('clear', HTMLButtonElement);
const retryButton = element('retry', HTMLButtonElement);
const notice = element('notice', HTMLElement);
const refreshed = element('refreshed', HTMLElement);
const guide = element('guide', HTMLAnchorElement);
const check = element('check', HTMLElement);
const tryButton = element('try', HTMLButtonElement);
const continueButton = element('continue', HTMLButtonElement);
const saveButton = element('save', HTMLButtonElement);
const skipButton = element('skip', HTMLButtonElement);
const nextButton = element('next', HTMLButtonElement);

const TAKEN_REASONS: Record<Extract<TakenStatus, { taken: true }>['reason'], string> = {
  closed: 'it is closed',
  assigned: 'someone is assigned to it',
  'merged-pr': 'a merged pull request mentions it',
  'open-pr': 'an active open pull request mentions it',
};

const UNCHECKED_REASONS: Record<Extract<LiveCheck, { checked: false }>['reason'], string> = {
  'rate-limited': 'GitHub’s hourly limit for checks is used up',
  'not-found': 'GitHub can no longer find it',
  unreachable: 'GitHub could not be reached',
};

const projects = parseProjects(projectList);

let filters: Filters = NO_FILTERS;
let pool: IssuePool | undefined;
let current: Issue | undefined;
let checking: symbol | undefined;
const refused = new Set<string>();

function fillSelect(select: HTMLSelectElement, all: string, values: string[], chosen: string): void {
  select.replaceChildren(
    new Option(all, ''),
    ...values.map((value) => new Option(value, value)),
  );
  select.value = chosen;
}

function renderFilters(): void {
  const companies = [...new Set(projects.map((project) => project.company))].sort((a, b) =>
    a.localeCompare(b, 'en'),
  );
  fillSelect(companySelect, 'All companies', companies, filters.company);
  fillSelect(projectSelect, 'All projects', projectOptions(projects, filters), filters.repo);
  fillSelect(languageSelect, 'All languages', [...LANGUAGES], filters.language);
  beginnerToggle.checked = filters.beginner;
}

function showMessage(text: string, button?: HTMLButtonElement): void {
  card.hidden = true;
  message.hidden = false;
  messageText.textContent = text;
  clearButton.hidden = button !== clearButton;
  retryButton.hidden = button !== retryButton;
}

function showCard(issue: Issue, now: Date): void {
  message.hidden = true;
  card.hidden = false;
  element('source', HTMLElement).textContent = `${issue.company} · ${issue.repo}`;
  element('title', HTMLElement).textContent = issue.title;
  element('issue-language', HTMLElement).textContent = issue.language;
  element('age', HTMLElement).textContent = `Opened ${formatAge(issue.createdAt, now)}`;
  element('beginner', HTMLElement).textContent = issue.beginner ? 'Beginner tag' : 'No beginner tag';
  element('excerpt', HTMLElement).textContent = issue.excerpt;
  element('open', HTMLAnchorElement).href = issue.url;
  guide.hidden = issue.contributingUrl === undefined;
  guide.href = issue.contributingUrl ?? '';
}

function resetActions(): void {
  checking = undefined;
  check.textContent = '';
  tryButton.textContent = 'Try it';
  for (const button of [tryButton, saveButton, skipButton]) button.hidden = false;
  for (const button of [continueButton, nextButton]) button.hidden = true;
}

function showIssue(): void {
  if (!pool) return;

  const now = new Date();
  let data: UserData;
  try {
    data = loadUserData(localStorage);
  } catch {
    current = undefined;
    resetActions();
    showMessage('Your saved issues in this browser are damaged and could not be read. To replace them, import an exported file under My issues. To start again without them, clear this site’s data in your browser settings.', retryButton);
    return;
  }

  const matching = availableIssues(pool.issues, data, now).filter(
    (issue) => !refused.has(issue.url) && matchesFilters(issue, filters),
  );
  const kept = matching.find((issue) => issue.url === current?.url);
  if (!kept) resetActions();
  current = kept ?? pickIssue(matching, Math.random);

  if (current) {
    showCard(current, now);
  } else if (Object.values(filters).some(Boolean)) {
    showMessage('No issues match these filters.', clearButton);
  } else {
    showMessage('No issues left for now. Skipped issues return after 14 days.');
  }
}

function refreshIssue(): void {
  if (nextButton.hidden) showIssue();
}

async function load(): Promise<void> {
  showMessage('Loading issues…');
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}issues.json`);
    if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
    pool = parseIssuePool(await response.json());
  } catch (error) {
    console.error(error);
    showMessage('The issues could not be loaded.', retryButton);
    return;
  }

  const collectedAt = new Date(pool.collectedAt);
  refreshed.textContent = `Issues last refreshed ${collectedAt.toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}`;
  showIssue();
}

function setFilters(next: Filters): void {
  const repo = projectOptions(projects, next).includes(next.repo) ? next.repo : '';
  filters = { ...next, repo };
  renderFilters();
  showIssue();
}

function store(change: (data: UserData) => UserData): boolean {
  try {
    storeUserData(localStorage, change(loadUserData(localStorage)));
  } catch {
    notice.textContent = 'This could not be stored in your browser. Nothing was changed.';
    return false;
  }

  notice.textContent = '';
  return true;
}

function act(change: (data: UserData, issue: Issue) => UserData): void {
  const issue = current;
  if (issue && store((data) => change(data, issue))) showIssue();
}

function moveToTrying(issue: Issue, text: string): void {
  const stored = store((data) => listIssue(data, issue, 'trying'));
  resetActions();
  if (!stored) return;

  check.textContent = text;
  for (const button of [tryButton, saveButton, skipButton]) button.hidden = true;
  nextButton.hidden = false;
  nextButton.focus();
}

async function tryIssue(): Promise<void> {
  const issue = current;
  if (!issue || checking) return;

  resetActions();
  const attempt = Symbol();
  checking = attempt;
  notice.textContent = '';
  check.textContent = 'Checking on GitHub…';

  const result = await checkIssue(issue, new Date(), (input, init) => fetch(input, init));
  if (checking !== attempt) return;
  checking = undefined;

  if (!result.checked) {
    check.textContent = `This issue could not be checked: ${UNCHECKED_REASONS[result.reason]}.`;
    tryButton.textContent = 'Try again';
    continueButton.hidden = false;
  } else if (result.status.taken) {
    refused.add(issue.url);
    showIssue();
    notice.textContent = `“${issue.title}” is taken: ${TAKEN_REASONS[result.status.reason]}.`;
  } else if (result.status.stalePullRequest) {
    moveToTrying(
      issue,
      'Moved to Trying. Warning: an open pull request mentions this issue, but it has had no activity for 30 days.',
    );
  } else {
    moveToTrying(issue, 'Moved to Trying.');
  }
}

companySelect.addEventListener('change', () => {
  setFilters({ ...filters, company: companySelect.value });
});
projectSelect.addEventListener('change', () => {
  setFilters({ ...filters, repo: projectSelect.value });
});
languageSelect.addEventListener('change', () => {
  setFilters({ ...filters, language: languageSelect.value });
});
beginnerToggle.addEventListener('change', () => {
  setFilters({ ...filters, beginner: beginnerToggle.checked });
});
clearButton.addEventListener('click', () => {
  setFilters(NO_FILTERS);
});
retryButton.addEventListener('click', () => {
  void load();
});
saveButton.addEventListener('click', () => {
  act((data, issue) => listIssue(data, issue, 'saved'));
});
skipButton.addEventListener('click', () => {
  act((data, issue) => skipIssue(data, issue, new Date()));
});
tryButton.addEventListener('click', () => {
  void tryIssue();
});
continueButton.addEventListener('click', () => {
  if (current) moveToTrying(current, 'Moved to Trying without a check.');
});
nextButton.addEventListener('click', () => {
  notice.textContent = '';
  showIssue();
});
window.addEventListener('storage', refreshIssue);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) refreshIssue();
});

renderFilters();
void load();
