import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, inflateRawSync } from 'node:zlib';
import { zip } from './zip.js';

/** Reads the archive back through its central directory, as an unzip tool does. */
function unzipInMemory(archive: Buffer): Map<string, Buffer> {
  const eocd = archive.length - 22;
  expect(archive.readUInt32LE(eocd)).toBe(0x06054b50);
  const count = archive.readUInt16LE(eocd + 10);
  let at = archive.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    expect(archive.readUInt32LE(at)).toBe(0x02014b50);
    const flags = archive.readUInt16LE(at + 8);
    const checksum = archive.readUInt32LE(at + 16);
    const compressedSize = archive.readUInt32LE(at + 20);
    const size = archive.readUInt32LE(at + 24);
    const nameLength = archive.readUInt16LE(at + 28);
    const localOffset = archive.readUInt32LE(at + 42);
    const name = archive.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    expect(flags & 0x0800).toBe(0x0800);

    expect(archive.readUInt32LE(localOffset)).toBe(0x04034b50);
    const localName = archive.readUInt16LE(localOffset + 26);
    const dataStart = localOffset + 30 + localName + archive.readUInt16LE(localOffset + 28);
    const data = inflateRawSync(archive.subarray(dataStart, dataStart + compressedSize));
    expect(data.length).toBe(size);
    expect(crc32(data)).toBe(checksum);
    out.set(name, data);
    at += 46 + nameLength;
  }
  return out;
}

describe('zip (plan 96, step 15)', () => {
  const entries = [
    { name: 'README.md', data: Buffer.from('# Your data\n') },
    { name: 'data/ai.json', data: Buffer.from(JSON.stringify({ calls: Array(200).fill({ credits: '0.000100' }) })) },
    { name: 'data/læring-ø.json', data: Buffer.from('{"слова":["hund"]}') },
    { name: 'empty.json', data: Buffer.alloc(0) },
  ];

  it('round-trips names (UTF-8) and contents', () => {
    const files = unzipInMemory(zip(entries, new Date('2026-12-02T10:11:12Z')));

    expect([...files.keys()]).toEqual(entries.map((e) => e.name));
    for (const e of entries) expect(files.get(e.name)!.equals(e.data)).toBe(true);
  });

  it('compresses repetitive JSON', () => {
    const big = entries[1]!;
    expect(zip([big]).length).toBeLessThan(big.data.length / 5);
  });

  it('an empty archive is still a valid zip', () => {
    expect(unzipInMemory(zip([])).size).toBe(0);
  });

  const unzipTool = ['/usr/bin/unzip', '/bin/unzip'].find((p) => existsSync(p));
  (unzipTool ? it : it.skip)('passes `unzip -t`', () => {
    const dir = mkdtempSync(join(tmpdir(), 'zip-spec-'));
    try {
      const file = join(dir, 'a.zip');
      writeFileSync(file, zip(entries));
      const out = execFileSync(unzipTool!, ['-t', file]).toString();
      expect(out).toContain('No errors detected');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
