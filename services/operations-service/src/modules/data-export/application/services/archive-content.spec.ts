import { userDataExportSection, type UserDataExportSection } from '@ssz/contracts';
import { archiveEntries, collectLinks } from './archive-content.js';

const USER = 'u-1';
const section = (service: UserDataExportSection['service'], content: Partial<UserDataExportSection> = {}) =>
  userDataExportSection(service, USER, { sections: content.sections ?? {}, assets: content.assets ?? [] });

describe('archive content (plan 96, step 15)', () => {
  const engine = section('exercise-engine', {
    sections: { attempts: [{ id: 'a' }, { id: 'b' }] },
    assets: [{ assetId: 'rec-1', section: 'attempts', kind: 'submission_recording', createdAt: '2026-11-01T00:00:00Z', label: 'Les høyt' }],
  });
  const media = section('media', {
    sections: { files: [{ assetId: 'rec-1' }, { assetId: 'img-1' }] },
    assets: [
      { assetId: 'rec-1', section: 'files', kind: 'submission_recording', createdAt: '2026-11-01T00:00:00Z' },
      { assetId: 'img-1', section: 'files', kind: 'profile_avatar', createdAt: '2026-10-01T00:00:00Z' },
    ],
  });

  it('keeps one link per file, described by the first section that named it', () => {
    const links = collectLinks([engine, media], (id) => `https://web/x/${id}`);

    expect(links).toEqual([
      {
        assetId: 'rec-1',
        service: 'exercise-engine',
        section: 'attempts',
        kind: 'submission_recording',
        createdAt: '2026-11-01T00:00:00Z',
        label: 'Les høyt',
        link: 'https://web/x/rec-1',
      },
      expect.objectContaining({ assetId: 'img-1', service: 'media', link: 'https://web/x/img-1' }),
    ]);
  });

  it('writes README, one JSON per service as answered, and files.json', () => {
    const links = collectLinks([engine, media], (id) => `https://web/x/${id}`);
    const entries = archiveEntries({
      exportId: 'e-1',
      userId: USER,
      generatedAt: new Date('2026-12-02T10:00:00Z'),
      expiresAt: new Date('2026-12-09T10:00:00Z'),
      sections: [engine, media],
      links,
    });

    expect(entries.map((e) => e.name)).toEqual(['README.md', 'data/exercise-engine.json', 'data/media.json', 'files.json']);
    expect(JSON.parse(entries[1]!.data.toString())).toEqual(engine);
    expect(JSON.parse(entries[3]!.data.toString())).toEqual(links);
    const readme = entries[0]!.data.toString();
    expect(readme).toContain('| `data/exercise-engine.json` | your exercise attempts, answers, verdicts and remarks | 2 |');
    expect(readme).toContain('lists 2 file(s)');
    expect(readme).toContain('2026-12-09T10:00:00.000Z');
    expect(readme).toContain('`e-1`');
  });
});
