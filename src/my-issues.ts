import { formatAge } from './age.ts';
import { element } from './dom.ts';
import type { Issue } from './shared/issue.ts';
import {
  exportUserData,
  importUserData,
  isList,
  issuesIn,
  listIssue,
  LISTS,
  loadUserData,
  storeUserData,
  type List,
  type UserData,
} from './user-data.ts';
import './style.css';

const lists = element('lists', HTMLElement);
const notice = element('notice', HTMLElement);
const exportButton = element('export', HTMLButtonElement);
const importButton = element('import', HTMLButtonElement);
const fileInput = element('file', HTMLInputElement);

const LIST_NAMES: Record<List, string> = {
  saved: 'Saved',
  trying: 'Trying',
  solved: 'Solved',
  tried: 'Tried',
  taken: 'Taken',
};

const LIST_MEANINGS: Record<List, string> = {
  saved: 'Keep for later',
  trying: 'Working on it now',
  solved: 'You solved it',
  tried: 'You tried and gave up',
  taken: 'Someone else solved it first',
};

function externalLink(text: string, href: string): HTMLAnchorElement {
  const link = document.createElement('a');
  link.textContent = text;
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function paragraph(text: string): HTMLParagraphElement {
  const result = document.createElement('p');
  result.textContent = text;
  return result;
}

function listSelect(issue: Issue, list: List): HTMLSelectElement {
  const select = document.createElement('select');
  select.replaceChildren(...LISTS.map((option) => new Option(LIST_NAMES[option], option)));
  select.value = list;
  select.dataset.url = issue.url;
  select.addEventListener('change', () => {
    if (isList(select.value)) move(issue, select.value);
  });
  return select;
}

function issueRow(issue: Issue, list: List, now: Date): HTMLLIElement {
  const link = externalLink(issue.title, issue.url);
  link.dir = 'auto';
  const facts = paragraph(
    `${issue.company} · ${issue.repo} · ${issue.language} · Opened ${formatAge(issue.createdAt, now)}`,
  );
  const details = document.createElement('div');
  details.append(link, facts);
  if (issue.contributingUrl !== undefined) {
    const guide = document.createElement('p');
    guide.append(externalLink('Contribution guide', issue.contributingUrl));
    details.append(guide);
  }

  const label = document.createElement('label');
  label.append('List ', listSelect(issue, list));

  const row = document.createElement('li');
  row.append(details, label);
  return row;
}

function listSection(data: UserData, list: List, now: Date): HTMLElement {
  const issues = issuesIn(data, list);
  const heading = document.createElement('h2');
  heading.textContent = `${LIST_NAMES[list]} (${String(issues.length)})`;

  const section = document.createElement('section');
  section.className = 'list';
  section.append(heading, paragraph(LIST_MEANINGS[list]));

  if (issues.length > 0) {
    const rows = document.createElement('ul');
    rows.append(...issues.map((issue) => issueRow(issue, list, now)));
    section.append(rows);
  }
  return section;
}

function render(): void {
  let data: UserData;
  try {
    data = loadUserData(localStorage);
  } catch {
    exportButton.disabled = true;
    lists.replaceChildren(
      paragraph(
        'Your saved issues in this browser are damaged and could not be read. To replace them, import an exported file. To start again without them, clear this site’s data in your browser settings.',
      ),
    );
    return;
  }

  const now = new Date();
  exportButton.disabled = false;
  lists.replaceChildren(...LISTS.map((list) => listSection(data, list, now)));
}

function move(issue: Issue, list: List): void {
  try {
    storeUserData(localStorage, listIssue(loadUserData(localStorage), issue, list));
    notice.textContent = '';
  } catch {
    notice.textContent = 'This could not be stored in your browser. Nothing was changed.';
  }

  render();
  [...lists.querySelectorAll('select')]
    .find((select) => select.dataset.url === issue.url)
    ?.focus();
}

function exportFile(): void {
  let text: string;
  try {
    text = exportUserData(loadUserData(localStorage));
  } catch {
    notice.textContent = 'Your issues could not be read, so nothing was exported.';
    return;
  }

  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'issue-finder.json';
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  });
  notice.textContent = '';
}

async function importFile(file: File): Promise<void> {
  let data: UserData;
  try {
    data = importUserData(await file.text());
  } catch (error) {
    console.error(error);
    notice.textContent = `“${file.name}” is not a valid issue-finder export. Nothing was changed.`;
    return;
  }

  const contents = `Issues in lists: ${String(data.listed.length)}. Skipped issues: ${String(data.skipped.length)}.`;
  if (!confirm(`Replace all your lists and skips with this file?\n\n${contents}`)) {
    notice.textContent = 'Import cancelled. Nothing was changed.';
    return;
  }

  try {
    storeUserData(localStorage, data);
    notice.textContent = 'Import finished.';
  } catch {
    notice.textContent = 'This could not be stored in your browser. Nothing was changed.';
  }
  render();
}

exportButton.addEventListener('click', exportFile);
importButton.addEventListener('click', () => {
  fileInput.click();
});
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (file) void importFile(file);
});
window.addEventListener('storage', render);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) render();
});

render();
