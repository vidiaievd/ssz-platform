import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../config/configuration.js';

/** One teachable item of a unit, as content-service orders them. */
export interface OutlineItem {
  id: string;
  itemType: string;
  position: number;
}

export interface OutlineUnit {
  id: string;
  title: string | null;
  /** Position among the course's units, counted across levels, starting at 1. */
  order: number;
  items: OutlineItem[];
}

/**
 * What a published course actually trains, as the coverage report counts it.
 *
 * `bySkill` and `byFocus` are margins of the same table; `byPair` is the table. A margin
 * of zero is conclusive on its own, a non-zero one never is — which is why the pairs are
 * asked for rather than multiplied out of the margins.
 */
export interface CourseCoverage {
  containerId: string;
  /** False when nothing is published — not a course of zeroes, a course with no version. */
  available: boolean;
  total: number;
  bySkill: Record<string, number>;
  byFocus: Record<string, number>;
  /** `byPair[skill][focus]`. Absent from an older content-service; then the margins are all there is. */
  byPair?: Record<string, Record<string, number>>;
  emptySkills: string[];
}

/** An atom as content-service names it. Absent from an answer means retired or gone. */
export interface AtomDescriptor {
  atomType: string;
  atomId: string;
  title: string;
  track: string | null;
  /** The grammar rule an atom belongs to; null for a word. */
  parentId: string | null;
}

/** One fact a unit teaches, as the atom coverage report counts it. */
export interface UnitAtom {
  atomType: string;
  atomId: string;
  /** The course's own atom behind a catalogue key in `atomId`. */
  courseAtomId?: string;
  title: string;
  track: string;
  parentId: string | null;
  /** Empty for an atom the unit only practises — it is revision, not new material. */
  introducedBy: string[];
  focusItems: number;
  contextItems: number;
  byModality: Record<string, number>;
}

export interface CourseOutline {
  containerId: string;
  /** `null` when nothing is published — a legal state, not a failure. */
  versionId: string | null;
  units: OutlineUnit[];
}

/**
 * The published shape of a course, asked of the service that owns it.
 *
 * Analytics needs it to answer anything about a *unit*: every number this service holds
 * is per item or per attempt, and "how much of unit 4 landed" has no meaning until items
 * are grouped. The grouping is a fact about the published version — content-service
 * already computes it for the scheduler (`internal/containers/:id/outline`), and a second
 * derivation here would eventually disagree with the course a student is looking at.
 *
 * Best-effort, like the engine client beside it: unreachable answers `null`, and the
 * caller keeps the outline it already had rather than deleting a course's units because
 * a request timed out.
 */
@Injectable()
export class ContentClient {
  private readonly logger = new Logger(ContentClient.name);
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(private readonly config: ConfigService<AppConfig>) {
    const content = this.config.get<AppConfig['content']>('content');
    this.baseUrl = content?.baseUrl ?? 'http://content-service:3003';
    this.token = content?.token ?? 'internal-dev-token';
  }

  async getCourseOutline(containerId: string): Promise<CourseOutline | null> {
    try {
      // content-service mounts everything under a global `/api/v1`, internal routes
      // included — a call without it 404s silently.
      const res = await fetch(`${this.baseUrl}/api/v1/internal/containers/${containerId}/outline`, {
        headers: { 'x-internal-token': this.token },
      });

      if (!res.ok) {
        this.logger.warn(`Outline for container ${containerId} failed: ${res.status}`);
        return null;
      }

      return (await res.json()) as CourseOutline;
    } catch (error) {
      this.logger.warn(
        `Outline for container ${containerId} unreachable: ${(error as Error).message}`,
      );
      return null;
    }
  }

  /**
   * What the published course trains, so that "the learner has not done this" can be
   * told from "the course contains none of it" (plan 58, phase 4).
   *
   * `null` when content could not be asked, and the caller then leaves the question open
   * rather than answering `noContent`: blaming the course for a request that timed out
   * is the same class of lie as a zero.
   */
  async getCoverage(containerId: string): Promise<CourseCoverage | null> {
    try {
      const res = await fetch(
        `${this.baseUrl}/api/v1/internal/containers/${containerId}/coverage`,
        { headers: { 'x-internal-token': this.token } },
      );

      if (!res.ok) {
        this.logger.warn(`Coverage for container ${containerId} failed: ${res.status}`);
        return null;
      }

      return (await res.json()) as CourseCoverage;
    } catch (error) {
      this.logger.warn(
        `Coverage for container ${containerId} unreachable: ${(error as Error).message}`,
      );
      return null;
    }
  }

  /**
   * The facts one unit teaches — plan 63 phase 8.
   *
   * The only look forward the next-practice list has: everything else it assembles is
   * about answers already given. What a unit introduces is a fact about its published
   * composition, so it is asked for rather than derived from the evidence this service
   * holds — evidence, by definition, says nothing about what has not happened yet.
   *
   * `null` when content could not be asked, and the caller then leaves `upcoming` out
   * instead of reporting that the next unit teaches nothing.
   */
  async getUnitAtoms(containerId: string): Promise<UnitAtom[] | null> {
    try {
      const res = await fetch(
        `${this.baseUrl}/api/v1/internal/containers/${containerId}/atom-coverage`,
        { headers: { 'x-internal-token': this.token } },
      );

      if (!res.ok) {
        this.logger.warn(`Atom coverage for container ${containerId} failed: ${res.status}`);
        return null;
      }

      const body = (await res.json()) as { available: boolean; atoms: UnitAtom[] };
      // Nothing published is an empty unit, not an unreachable one: the caller should
      // stop looking forward rather than retry.
      return body.available ? body.atoms : [];
    } catch (error) {
      this.logger.warn(
        `Atom coverage for container ${containerId} unreachable: ${(error as Error).message}`,
      );
      return null;
    }
  }

  /**
   * How one course words the catalogue atoms it is linked to (plan 101, step 25), by catalogue key.
   * Empty without a course, and when content could not be asked: the catalogue name still stands.
   */
  async getCourseAtomTitles(courseId: string | null): Promise<Map<string, string>> {
    const atoms = courseId === null ? null : await this.getUnitAtoms(courseId);
    const titles = new Map<string, Set<string>>();
    for (const atom of atoms ?? []) {
      if (atom.courseAtomId === undefined) continue;
      titles.set(atom.atomId, (titles.get(atom.atomId) ?? new Set()).add(atom.title));
    }
    return new Map([...titles].map(([atomId, set]) => [atomId, [...set].join(' · ')]));
  }

  /**
   * What the atoms a report is about are called (plan 63, phase 4).
   *
   * This service holds addresses and nothing else — an address reaches it through the
   * event stream as two strings — so the names have to be asked for. Best-effort like the
   * rest: unreachable answers an empty map and the caller draws the row without a name
   * rather than dropping a real finding because content-service was restarting.
   */
  async describeAtoms(
    refs: ReadonlyArray<{ atomType: string; atomId: string }>,
    locale = 'en',
  ): Promise<Map<string, AtomDescriptor>> {
    const named = new Map<string, AtomDescriptor>();
    if (refs.length === 0) return named;

    try {
      const res = await fetch(`${this.baseUrl}/api/v1/internal/atoms/describe`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-internal-token': this.token },
        body: JSON.stringify({ refs, locale }),
      });

      if (!res.ok) {
        this.logger.warn(`Atom names failed: ${res.status}`);
        return named;
      }

      for (const atom of (await res.json()) as AtomDescriptor[]) {
        named.set(`${atom.atomType}:${atom.atomId}`, atom);
      }
      return named;
    } catch (error) {
      this.logger.warn(`Atom names unreachable: ${(error as Error).message}`);
      return named;
    }
  }
}
