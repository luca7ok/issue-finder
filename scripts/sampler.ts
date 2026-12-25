import type { Issue } from '../src/shared/issue.ts';

interface Sample {
  tagged: Issue[];
  untagged: Issue[];
}

const GROUP_SIZE = 25;

function pickSome(issues: Issue[], random: () => number): Issue[] {
  const rest = [...issues];
  const picked: Issue[] = [];

  while (picked.length < GROUP_SIZE && rest.length > 0) {
    picked.push(...rest.splice(Math.floor(random() * rest.length), 1));
  }

  return picked;
}

export function sampleIssues(issues: Issue[], random: () => number): Sample {
  return {
    tagged: pickSome(issues.filter((issue) => issue.beginner), random),
    untagged: pickSome(issues.filter((issue) => !issue.beginner), random),
  };
}

function formatGroup(name: string, issues: Issue[]): string[] {
  return [
    `${name} (${String(issues.length)})`,
    ...issues.flatMap(({ repo, title, url }, index) => [
      `${String(index + 1).padStart(2)}. ${repo}: ${title.replace(/[\p{Cc}\p{Cf}]+/gu, ' ')}`,
      `    ${url}`,
    ]),
  ];
}

export function formatSample({ tagged, untagged }: Sample): string {
  return [...formatGroup('Tagged', tagged), '', ...formatGroup('Untagged', untagged)].join('\n');
}
