import { Assessment } from '../../shared/models/assessment';
import { SavingsOpportunity } from '../../shared/models/explore-opps';
import { PHAST as SharedPHAST } from '../../shared/models/phast/phast';
import { ExploreOpportunityCategory, PHAST } from '../models/phast';
import { LegacyCopyFingerprint, LegacyFlagField, LegacyModification, ProcessHeatingModification } from '../models/modification';
import { ExploreOpportunityFlags, getEffectiveExploreOpportunityFlags } from '../explore-opportunities/opportunity-differences.util';
import { getEffectivePhast } from './scenario-merge.util';

const LEGACY_FLAG_KEYS: Record<ExploreOpportunityCategory, LegacyFlagField> = {
  [ExploreOpportunityCategory.FlueGas]: 'exploreOppsShowFlueGas',
  [ExploreOpportunityCategory.AirTemp]: 'exploreOppsShowAirTemp',
  [ExploreOpportunityCategory.Material]: 'exploreOppsShowMaterial',
  [ExploreOpportunityCategory.AllTimeOpen]: 'exploreOppsShowAllTimeOpen',
  [ExploreOpportunityCategory.Opening]: 'exploreOppsShowOpening',
  [ExploreOpportunityCategory.AllEmissivity]: 'exploreOppsShowAllEmissivity',
  [ExploreOpportunityCategory.Cooling]: 'exploreOppsShowCooling',
  [ExploreOpportunityCategory.Atmosphere]: 'exploreOppsShowAtmosphere',
  [ExploreOpportunityCategory.Operations]: 'exploreOppsShowOperations',
  [ExploreOpportunityCategory.Leakage]: 'exploreOppsShowLeakage',
  [ExploreOpportunityCategory.Slag]: 'exploreOppsShowSlag',
  [ExploreOpportunityCategory.EfficiencyData]: 'exploreOppsShowEfficiencyData',
  [ExploreOpportunityCategory.Wall]: 'exploreOppsShowWall',
  [ExploreOpportunityCategory.AllTemp]: 'exploreOppsShowAllTemp',
  [ExploreOpportunityCategory.Fixtures]: 'exploreOppsShowFixtures',
};

/** The fields of a modification the legacy module reads, besides its id and notes. */
export type LegacyModificationCopy = Pick<LegacyModification, 'phast' | 'exploreOpportunities' | LegacyFlagField>;

/** The value legacy fills a missing flag with on open (phast.component.ts `setExploreOppsDefaults`). */
const NO_OPPORTUNITY: SavingsOpportunity = { hasOpportunity: false, display: '' };

/**
 * Legacy's flat Explore Opportunities fields for a modification, with the flags the legacy module would turn on itself.
 * Legacy's `exploreOpportunities` marks whether the modification is edited in Explore Opportunities or Modify Conditions,
 * which decides the tab legacy opens, so a modification that has one keeps it.
 * @param baseline the baseline
 * @param modification the modification
 * @param effective the modification's effective data
 * @returns `exploreOpportunities` and a field for each flag the modification has
 */
export function toLegacyExploreFlags(baseline: PHAST, modification: ProcessHeatingModification, effective: PHAST): Pick<LegacyModification, 'exploreOpportunities' | LegacyFlagField> {
  const flags: ExploreOpportunityFlags = getEffectiveExploreOpportunityFlags(modification.exploreOpportunityFlags, baseline, effective);
  const hasEnabledOpportunity = Object.values(flags).some(flag => flag?.hasOpportunity);
  const exploreOpportunities = (modification as LegacyModification).exploreOpportunities ?? hasEnabledOpportunity;
  const legacyFlags: Pick<LegacyModification, 'exploreOpportunities' | LegacyFlagField> = { exploreOpportunities };
  (Object.keys(flags) as ExploreOpportunityCategory[]).forEach(category => {
    legacyFlags[LEGACY_FLAG_KEYS[category]] = flags[category];
  });
  return legacyFlags;
}

/**
 * Keeps Auxiliary Power and hidden-tab losses, which the legacy module still shows and calculates.
 * Leaves out `modifications`: `getEffectivePhast` spreads the baseline, so the copy would nest the modification list again on every save.
 * @param baseline the baseline
 * @param modification the modification
 * @returns what the legacy module reads for the modification: a full `phast` copy and every legacy flag field
 */
export function toLegacyModificationCopy(baseline: PHAST, modification: ProcessHeatingModification): LegacyModificationCopy {
  const effective = getEffectivePhast(baseline, modification);
  const { modifications, selectedModificationId, setupDone, valid, auxEquipment, auxiliaryEquipment, ...phast } = effective;
  const legacyFlags = toLegacyExploreFlags(baseline, modification, effective);
  const copy: LegacyModificationCopy = { phast, exploreOpportunities: legacyFlags.exploreOpportunities };
  Object.values(LEGACY_FLAG_KEYS).forEach(field => {
    copy[field] = legacyFlags[field] ?? NO_OPPORTUNITY;
  });
  return copy;
}

/**
 * Every modification gets a current legacy copy and its fingerprint; the shared baseline is left as is.
 * @param phast the assessment's data in this module's shape
 * @returns a copy whose modifications carry the legacy fields, or `phast` when it has no modifications
 */
export function withLegacyCopies(phast: PHAST): PHAST {
  const modifications = phast.modifications as ProcessHeatingModification[] | undefined;
  if (!modifications?.length) {
    return phast;
  }
  return {
    ...phast,
    modifications: modifications.map(modification => {
      const copy = toLegacyModificationCopy(phast, modification);
      return { ...modification, ...copy, legacyCopyFingerprint: fingerprintLegacyCopy(copy) };
    }),
  };
}

/**
 * @param assessment Process Heating assessment as this module holds it
 * @returns a copy whose modifications carry current legacy copies, as every save writes them
 */
export function assessmentWithLegacyCopies(assessment: Assessment): Assessment {
  return { ...assessment, phast: withLegacyCopies(assessment.phast as unknown as PHAST) as unknown as SharedPHAST };
}

/**
 * Leaves out `valid`, which legacy sets on the copy whenever it saves.
 * @param modification a modification's legacy fields, as written here or as saved by the legacy module
 * @returns hashes of the `phast` copy and of the legacy flag fields
 */
export function fingerprintLegacyCopy(modification: LegacyModificationCopy): LegacyCopyFingerprint {
  const { valid, ...phast } = modification.phast ?? {};
  const flags = Object.values(LEGACY_FLAG_KEYS).map(field => modification[field]);
  return { phast: hashString(canonicalJson(phast)), exploreFlags: hashString(canonicalJson(flags)) };
}

/** JSON with object keys sorted, so the same data always gives the same text whatever order it was built in. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, nested: unknown) => {
    if (!nested || typeof nested !== 'object' || Array.isArray(nested)) {
      return nested;
    }
    const sorted: Record<string, unknown> = {};
    Object.keys(nested).sort().forEach(key => {
      sorted[key] = (nested as Record<string, unknown>)[key];
    });
    return sorted;
  });
}

/** cyrb53 (public domain): a 53-bit non-cryptographic hash, used only to tell whether a copy changed. */
function hashString(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const charCode = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ charCode, 2654435761);
    h2 = Math.imul(h2 ^ charCode, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
