import {
  DATA_EXPORT_RETENTION_DAYS,
  USER_DATA_EXPORT_FORMAT_VERSION,
  type UserDataExportSection,
  type UserDataService,
} from '@ssz/contracts';
import type { ZipEntry } from '../../../../shared/kernel/zip.js';

/** A file of the user's the archive points at (plan 96, Q3): one per asset, whichever section named it first. */
export interface ArchiveLink {
  assetId: string;
  service: UserDataService;
  section: string;
  kind: string;
  createdAt: string;
  label?: string;
  /** Our own route (through the web): it signs a media link for one hour on each open, while the archive lives. */
  link: string;
}

/**
 * One link per asset, in the order the sections are given (the collector passes `USER_DATA_SERVICES` order,
 * so a recording is described by exercise-engine's attempt before media's plain file list names it).
 */
export function collectLinks(
  sections: readonly UserDataExportSection[],
  linkOf: (assetId: string) => string,
): ArchiveLink[] {
  const seen = new Set<string>();
  const links: ArchiveLink[] = [];
  for (const section of sections) {
    for (const asset of section.assets) {
      if (seen.has(asset.assetId)) continue;
      seen.add(asset.assetId);
      links.push({
        assetId: asset.assetId,
        service: section.service,
        section: asset.section,
        kind: asset.kind,
        createdAt: asset.createdAt,
        ...(asset.label ? { label: asset.label } : {}),
        link: linkOf(asset.assetId),
      });
    }
  }
  return links;
}

export interface ArchiveInput {
  exportId: string;
  userId: string;
  generatedAt: Date;
  expiresAt: Date;
  sections: readonly UserDataExportSection[];
  links: readonly ArchiveLink[];
}

/** What each service's file holds, for the README — in plain words, not table names. */
const SERVICE_NOTES: Record<UserDataService, string> = {
  auth: 'your account: e-mail, sign-in settings, roles, sessions (no passwords, tokens or codes)',
  'user-profile': 'your profile: name, languages, level, preferences',
  organization: 'schools and groups you belong to, applications and invitations',
  content: 'your saved words and the materials you authored (titles only)',
  learning: 'courses, assignments, progress and spaced-repetition cards',
  'exercise-engine': 'your exercise attempts, answers, verdicts and remarks',
  media: 'the files you uploaded or recorded (listed; the files themselves are links, see files.json)',
  notification: 'messages and e-mails the platform sent you',
  analytics: 'what the platform worked out about your learning (activity, mastery, weak points)',
  scheduling: 'lessons and exam marks',
  ai: 'AI features you used and the credits they spent',
  subscription: 'your plan, its history and grants',
};

function rowCount(section: UserDataExportSection): number {
  return Object.values(section.sections).reduce((sum, rows) => sum + rows.length, 0);
}

function readme(input: ArchiveInput): string {
  const lines = [
    '# Your data',
    '',
    `This archive holds everything the platform keeps about your account (user id \`${input.userId}\`),`,
    `as it was on ${input.generatedAt.toISOString()}. It answers a request under GDPR articles 15 and 20.`,
    '',
    '## Files',
    '',
    '- `README.md` — this file.',
    '- `data/<service>.json` — one file per part of the platform. Each holds `sections`: named lists of rows',
    '  (for example `attempts`, `enrollments`). Dates are UTC (ISO 8601). Ids appear only where they join rows',
    '  of this archive.',
    '- `files.json` — your recordings and uploads. They are not inside the archive: each has a `link`.',
    '',
    '| File | What it holds | Rows |',
    '|---|---|---|',
    ...input.sections.map(
      (s) => `| \`data/${s.service}.json\` | ${SERVICE_NOTES[s.service]} | ${rowCount(s)} |`,
    ),
    '',
    '## Links to your files',
    '',
    `\`files.json\` lists ${input.links.length} file(s). A link works while you are signed in and until`,
    `${input.expiresAt.toISOString()} (${DATA_EXPORT_RETENTION_DAYS} days after the archive was made); each`,
    'opening gives a download valid for one hour. After that, ask for a new archive.',
    '',
    '## What is not here',
    '',
    "Passwords, tokens and security codes; other people's personal data (who reviewed or invited you is left",
    'out); internal bookkeeping of the services; answer keys of exercises. Questions — contact support.',
    '',
    `Format version ${USER_DATA_EXPORT_FORMAT_VERSION}. Export id \`${input.exportId}\`.`,
    '',
  ];
  return lines.join('\n');
}

const json = (value: unknown): Buffer => Buffer.from(`${JSON.stringify(value, null, 2)}\n`, 'utf8');

/** The archive's files: README, one JSON per service (as the service answered), the file links. */
export function archiveEntries(input: ArchiveInput): ZipEntry[] {
  return [
    { name: 'README.md', data: Buffer.from(readme(input), 'utf8') },
    ...input.sections.map((s) => ({ name: `data/${s.service}.json`, data: json(s) })),
    { name: 'files.json', data: json(input.links) },
  ];
}
