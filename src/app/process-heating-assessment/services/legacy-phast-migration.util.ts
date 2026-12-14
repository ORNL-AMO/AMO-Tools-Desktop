import { computeMigratedExploreOpportunityFlags, LegacyModification, ProcessHeatingModification } from '../models/modification';
import { PHAST } from '../models/phast';
import { migrateLegacyAuxEquipment } from './auxiliary-equipment-migration.util';
import { fingerprintLegacyCopy } from './legacy-phast-copy.util';
import { deriveScenarioOverridesFromLegacyModification, rederiveScenarioOverrides } from './scenario-merge.util';

/**
 * Gives each modification last written by legacy (a full `phast` clone and flat `exploreOppsShowX` fields) the
 * `scenarioOverrides` and `exploreOpportunityFlags` this module reads, and migrates legacy auxiliary equipment.
 * A modification this module already saved takes the legacy module's edits to its copy, if any.
 * `modification.phast` and the legacy flags are kept so the legacy module can still read the record.
 * @param phast baseline as saved, in either module's shape
 * @param unitsOfMeasure the assessment's unit system
 * @returns the baseline with every modification in this module's shape
 */
export function migrateLegacyPhast(phast: PHAST, unitsOfMeasure: string): PHAST {
  const processHeating = migrateLegacyAuxEquipment(phast, unitsOfMeasure);
  const modifications = processHeating.modifications?.map(modification => {
    const legacyModification = modification as LegacyModification;
    return legacyModification.scenarioOverrides
      ? withLegacyEdits(legacyModification, processHeating)
      : {
        ...modification,
        scenarioOverrides: deriveScenarioOverridesFromLegacyModification(
          migrateLegacyAuxEquipment(legacyModification.phast, unitsOfMeasure, processHeating.auxiliaryEquipment), processHeating),
        exploreOpportunityFlags: computeMigratedExploreOpportunityFlags(legacyModification),
      };
  });
  return modifications ? { ...processHeating, modifications } : processHeating;
}

/**
 * Compares the modification's legacy fields with the fingerprint of what this module last wrote to them.
 * A modification saved here before copies were kept current has no fingerprint, and its copy is stale, so it is left as is.
 * @param modification a modification this module has saved
 * @param baseline the baseline
 * @returns the modification with overrides or flags re-derived from whichever legacy fields the legacy module changed
 */
function withLegacyEdits(modification: LegacyModification, baseline: PHAST): ProcessHeatingModification {
  const written = modification.legacyCopyFingerprint;
  if (!written || !modification.phast) {
    return modification;
  }
  const saved = fingerprintLegacyCopy(modification);
  let migrated: ProcessHeatingModification = modification;
  if (saved.phast !== written.phast) {
    migrated = { ...migrated, scenarioOverrides: rederiveScenarioOverrides(modification.phast, baseline, modification.scenarioOverrides) };
  }
  if (saved.exploreFlags !== written.exploreFlags) {
    migrated = { ...migrated, exploreOpportunityFlags: computeMigratedExploreOpportunityFlags(modification) };
  }
  return migrated;
}
