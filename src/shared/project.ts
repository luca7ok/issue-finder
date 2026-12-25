export const LANGUAGES = ['C++', 'C', 'Python', 'Java'] as const;

export type Language = (typeof LANGUAGES)[number];

export interface Project {
  company: string;
  repo: string;
  language: Language;
  contributingUrl?: string;
}

const EXCLUDED_REPOS = [
  'microsoft/playwright',
  'openai/openai-python',
  'openai/openai-agents-python',
  'cloudflare/workers-sdk',
];

const FIELDS = ['company', 'repo', 'language', 'contributingUrl'];

const REPO_PATTERN = /^[A-Za-z0-9-]+\/(?!\.{1,2}$)[A-Za-z0-9._-]+$/;

export function isExcluded(repo: string): boolean {
  return EXCLUDED_REPOS.includes(repo.toLowerCase());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLanguage(value: unknown): value is Language {
  return LANGUAGES.some((language) => language === value);
}

function isHttpsUrl(value: unknown): value is string {
  return typeof value === 'string' && URL.canParse(value) && new URL(value).protocol === 'https:';
}

function parseProject(value: unknown, index: number): Project {
  const fail = (problem: string): never => {
    throw new Error(`Project ${String(index + 1)}: ${problem}`);
  };

  if (!isRecord(value)) return fail('must be an object');

  const unknownField = Object.keys(value).find((key) => !FIELDS.includes(key));
  if (unknownField !== undefined) fail(`unknown field "${unknownField}"`);

  const { company, repo, language, contributingUrl } = value;

  if (typeof company !== 'string' || company.trim() === '') return fail('company is missing');
  if (typeof repo !== 'string' || !REPO_PATTERN.test(repo)) return fail('repo must be owner/name');
  if (isExcluded(repo)) fail(`${repo} is excluded`);
  if (!isLanguage(language)) return fail(`language must be one of ${LANGUAGES.join(', ')}`);

  if (contributingUrl === undefined) return { company, repo, language };
  if (!isHttpsUrl(contributingUrl)) return fail('contributingUrl must be an https URL');

  return { company, repo, language, contributingUrl };
}

export function parseProjects(value: unknown): Project[] {
  if (!Array.isArray(value)) throw new Error('The project list must be a list');

  const projects = value.map(parseProject);
  const repos = new Set<string>();
  const companies = new Map<string, string>();

  for (const { company, repo } of projects) {
    if (repos.has(repo.toLowerCase())) throw new Error(`${repo} is listed twice`);
    repos.add(repo.toLowerCase());

    const spelling = companies.get(company.toLowerCase());
    if (spelling !== undefined && spelling !== company) {
      throw new Error(`Company "${company}" is also spelled "${spelling}"`);
    }
    companies.set(company.toLowerCase(), company);
  }

  return projects;
}
