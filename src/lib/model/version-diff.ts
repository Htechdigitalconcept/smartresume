/**
 * Compares a saved resume version against the current resume so users can
 * see what changed before restoring.
 */
import { allSkills, experienceItems, summaryText } from './query';
import type { Resume } from './schema';

export interface VersionDiff {
  headlineChanged: boolean;
  beforeHeadline: string;
  afterHeadline: string;
  summaryChanged: boolean;
  beforeSummary: string;
  afterSummary: string;
  skillsAdded: string[];
  skillsRemoved: string[];
  bulletsAdded: string[];
  bulletsRemoved: string[];
}

export function diffResumeVersions(before: Resume, after: Resume): VersionDiff {
  const beforeHeadline = before.profile.headline.trim();
  const afterHeadline = after.profile.headline.trim();
  const beforeSummary = summaryText(before).trim();
  const afterSummary = summaryText(after).trim();

  const beforeSkills = allSkills(before);
  const afterSkills = allSkills(after);
  const beforeSkillSet = new Set(beforeSkills.map((s) => s.toLowerCase()));
  const afterSkillSet = new Set(afterSkills.map((s) => s.toLowerCase()));

  const beforeBullets = experienceItems(before)
    .flatMap((r) => r.bullets.map((b) => b.text.trim()))
    .filter(Boolean);
  const afterBullets = experienceItems(after)
    .flatMap((r) => r.bullets.map((b) => b.text.trim()))
    .filter(Boolean);
  const beforeBulletSet = new Set(beforeBullets);
  const afterBulletSet = new Set(afterBullets);

  return {
    headlineChanged: beforeHeadline !== afterHeadline,
    beforeHeadline,
    afterHeadline,
    summaryChanged: beforeSummary !== afterSummary,
    beforeSummary,
    afterSummary,
    skillsAdded: afterSkills.filter((s) => !beforeSkillSet.has(s.toLowerCase())),
    skillsRemoved: beforeSkills.filter((s) => !afterSkillSet.has(s.toLowerCase())),
    bulletsAdded: afterBullets.filter((b) => !beforeBulletSet.has(b)),
    bulletsRemoved: beforeBullets.filter((b) => !afterBulletSet.has(b)),
  };
}

export function hasDiffChanges(diff: VersionDiff): boolean {
  return (
    diff.headlineChanged ||
    diff.summaryChanged ||
    diff.skillsAdded.length > 0 ||
    diff.skillsRemoved.length > 0 ||
    diff.bulletsAdded.length > 0 ||
    diff.bulletsRemoved.length > 0
  );
}
