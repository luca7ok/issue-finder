import projectList from '../projects.json';
import { formatAge } from './age.ts';
import { matchesFilters, NO_FILTERS, pickIssue, projectOptions, type Filters } from './pick.ts';
import { parseIssuePool, type Issue, type IssuePool } from './shared/issue.ts';
import { LANGUAGES, parseProjects } from './shared/project.ts';
import {
  availableIssues,
  loadUserData,
  saveIssue,
  skipIssue,
  storeUserData,
  type UserData,
} from './user-data.ts';
import './style.css';

function element<T extends HTMLElement>(id: string, type: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`#${id} is missing`);
  return found;
}

const companySelect = element('company', HTMLSelectElement);
const projectSelect = element('project', HTMLSelectElement);
const languageSelect = element('language', HTMLSelectElement);
const card = element('card', HTMLElement);
const message = element('message', HTMLElement);
const messageText = element('message-text', HTMLElement);
const clearButton = element('clear', HTMLButtonElement);
const retryButton = element('retry', HTMLButtonElement);
const notice = element('notice', HTMLElement);
const refreshed = element('refreshed', HTMLElement);
const guide = element('guide', HTMLAnchorElement);

const projects = parseProjects(projectList);

let filters: Filters = NO_FILTERS;
let pool: IssuePool | undefined;
let current: Issue | undefined;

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

function showIssue(): void {
  if (!pool) return;

  const now = new Date();
  let data: UserData;
  try {
    data = loadUserData(localStorage);
  } catch {
    current = undefined;
    showMessage('Your saved issues in this browser are damaged and could not be read. To start again without them, clear this site’s data in your browser settings.', retryButton);
    return;
  }

  const matching = availableIssues(pool.issues, data, now).filter((issue) =>
    matchesFilters(issue, filters),
  );
  current = matching.find((issue) => issue.url === current?.url) ?? pickIssue(matching, Math.random);

  if (current) {
    showCard(current, now);
  } else if (Object.values(filters).some((value) => value !== '')) {
    showMessage('No issues match these filters.', clearButton);
  } else {
    showMessage('No issues left for now. Skipped issues return after 14 days.');
  }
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

function act(change: (data: UserData, issue: Issue) => UserData): void {
  if (!current) return;

  try {
    storeUserData(localStorage, change(loadUserData(localStorage), current));
  } catch {
    notice.textContent = 'This could not be stored in your browser. Nothing was changed.';
    return;
  }

  notice.textContent = '';
  showIssue();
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
clearButton.addEventListener('click', () => {
  setFilters(NO_FILTERS);
});
retryButton.addEventListener('click', () => {
  void load();
});
element('save', HTMLButtonElement).addEventListener('click', () => {
  act(saveIssue);
});
element('skip', HTMLButtonElement).addEventListener('click', () => {
  act((data, issue) => skipIssue(data, issue, new Date()));
});

renderFilters();
void load();
