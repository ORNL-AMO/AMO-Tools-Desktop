/**
 * Round-trip test: legacy fixture -> scenarioOverrides migration -> getEffectivePhast -> results.
 *
 * Mirrors the resolver's migration (derive overrides for each legacy modification, then backfill
 * loss ids) and asserts the rebuilt scenarios produce the same PhastResults as the legacy
 * `modification.phast` snapshots. Reuses the existing snapshots; none are generated here.
 *
 * The "classic copy round trip" cases follow a modification through the legacy copy this module writes on
 * save (withLegacyCopies) and back (migrateLegacyPhast), as the two modules hand the assessment to each other.
 */

import { PHAST as SharedPHAST } from '../../shared/models/phast/phast';
import { Settings } from '../../shared/models/settings';
import { PhastResultsService } from '../../phast/phast-results.service';
import { PHAST } from '../models/phast';
import { LegacyModification, ProcessHeatingModification } from '../models/modification';
import { deriveScenarioOverridesFromLegacyModification, ensureLossIdsForPhast, getBaselineSnapshot, getEffectivePhast } from '../services/scenario-merge.util';
import { pairLossEntriesForPhast } from '../services/loss-pairing.util';
import { migrateLegacyPhast } from '../services/legacy-phast-migration.util';
import { withLegacyCopies } from '../services/legacy-phast-copy.util';
import { buildPhastServices } from './snapshot.helper';
import { FIXTURES } from './snapshot-fixtures';

function migrate(baseline: PHAST): PHAST {
  const modifications = baseline.modifications?.map(modification => {
    const legacyModification = modification as LegacyModification;
    return {
      ...modification,
      scenarioOverrides: deriveScenarioOverridesFromLegacyModification(legacyModification.phast, baseline),
    };
  });
  return ensureLossIdsForPhast({ ...baseline, modifications });
}

function toResults(service: PhastResultsService, phast: PHAST, settings: Settings): unknown {
  return JSON.parse(JSON.stringify(service.getResults(phast as unknown as SharedPHAST, settings)));
}

describe('Scenario round-trip: legacy fixtures through scenarioOverrides', () => {
  let phastResultsService: PhastResultsService;

  beforeAll(async () => {
    phastResultsService = (await buildPhastServices()).phastResultsService;
  });

  for (const { name, fixture, snapshots } of FIXTURES) {
    describe(name, () => {
      const raw = fixture.assessments[0];
      const settings: Settings = raw.settings;
      const modificationCount: number = raw.assessment.phast.modifications.length;

      it('baseline (after id backfill) matches snapshot', () => {
        const migrated = migrate(raw.assessment.phast);
        expect(toResults(phastResultsService, migrated, settings)).toEqual(snapshots.baseline);
      });

      for (let i = 0; i < modificationCount; i++) {
        it(`modification[${i}] rebuilt from scenarioOverrides matches snapshot`, () => {
          const migrated = migrate(raw.assessment.phast);
          const modification = migrated.modifications[i] as ProcessHeatingModification;
          const effective = getEffectivePhast(migrated, modification);
          expect(toResults(phastResultsService, effective, settings)).toEqual(snapshots[`modification_${i}`]);
        });
      }
    });
  }
});

/** What the resolver does on open, then what the persistence service writes. */
function openAndSave(phast: PHAST, settings: Settings): PHAST {
  return withLegacyCopies(pairLossEntriesForPhast(ensureLossIdsForPhast(migrateLegacyPhast(phast, settings.unitsOfMeasure))));
}

/** What the legacy module writes back when it opens and saves the assessment without an edit. */
function saveInLegacy(phast: PHAST, editCopy: (copy: PHAST) => void = () => {}): PHAST {
  const saved: PHAST = JSON.parse(JSON.stringify(phast));
  (saved.modifications as LegacyModification[]).forEach(modification => {
    modification.phast.valid = { isValid: true } as never;
    editCopy(modification.phast);
  });
  return saved;
}

function lossIds(phast: PHAST): string[] {
  return Object.values(phast.losses ?? {}).flatMap(items => (Array.isArray(items) ? items.map(item => item.id) : []));
}

describe('Scenario round-trip: classic copy round trip', () => {
  let phastResultsService: PhastResultsService;

  beforeAll(async () => {
    phastResultsService = (await buildPhastServices()).phastResultsService;
  });

  for (const { name, fixture, snapshots } of FIXTURES) {
    describe(name, () => {
      const raw = fixture.assessments[0];
      const settings: Settings = raw.settings;
      const modificationCount: number = raw.assessment.phast.modifications.length;

      for (let i = 0; i < modificationCount; i++) {
        it(`modification[${i}]'s legacy copy matches the legacy snapshot`, () => {
          const saved = openAndSave(raw.assessment.phast, settings);
          const copy = (saved.modifications[i] as LegacyModification).phast;
          expect(toResults(phastResultsService, copy, settings)).toEqual(snapshots[`modification_${i}`]);
        });
      }

      it('re-derives nothing when the legacy module saves without an edit', () => {
        const saved = openAndSave(raw.assessment.phast, settings);

        const reopened = migrateLegacyPhast(saveInLegacy(saved), settings.unitsOfMeasure);

        reopened.modifications.forEach((modification, index) => {
          const before = saved.modifications[index] as ProcessHeatingModification;
          expect((modification as ProcessHeatingModification).scenarioOverrides).toEqual(JSON.parse(JSON.stringify(before.scenarioOverrides)));
        });
      });

      for (let i = 0; i < modificationCount; i++) {
        it(`modification[${i}] keeps its results and loss ids when the legacy module drops the ids`, () => {
          const saved = openAndSave(raw.assessment.phast, settings);
          const stripIds = (copy: PHAST): void => Object.values(copy.losses ?? {}).forEach(items =>
            Array.isArray(items) && items.forEach(item => delete item.id));

          const reopened = migrateLegacyPhast(saveInLegacy(saved, stripIds), settings.unitsOfMeasure);
          const effective = getEffectivePhast(reopened, reopened.modifications[i] as ProcessHeatingModification);

          expect(toResults(phastResultsService, effective, settings)).toEqual(snapshots[`modification_${i}`]);
          expect(lossIds(effective)).toEqual(lossIds(getEffectivePhast(saved, saved.modifications[i] as ProcessHeatingModification)));
        });
      }

      it('shows a value changed in the legacy copy', () => {
        const saved = openAndSave(raw.assessment.phast, settings);

        const reopened = migrateLegacyPhast(saveInLegacy(saved, copy => copy.operatingCosts = { ...copy.operatingCosts, electricityCost: 0.5 }), settings.unitsOfMeasure);

        reopened.modifications.forEach(modification =>
          expect(getEffectivePhast(reopened, modification as ProcessHeatingModification).operatingCosts.electricityCost).toBe(0.5));
      });
    });
  }

  it('round-trips a modification created in this module', () => {
    const { fixture, snapshots } = FIXTURES.find(entry => entry.name === 'Fuel Example');
    const raw = fixture.assessments[0];
    const settings: Settings = raw.settings;
    const baseline = migrateLegacyPhast({ ...raw.assessment.phast, modifications: [] }, settings.unitsOfMeasure);
    const created: ProcessHeatingModification = { id: 'created', scenarioOverrides: { name: 'Created here', ...getBaselineSnapshot(baseline) } };

    const saved = openAndSave({ ...baseline, modifications: [created] }, settings);
    const copy = (saved.modifications[0] as LegacyModification).phast;
    const reopened = migrateLegacyPhast(saveInLegacy(saved), settings.unitsOfMeasure);

    expect(toResults(phastResultsService, copy, settings)).toEqual(snapshots.baseline);
    const savedOverrides = (saved.modifications[0] as ProcessHeatingModification).scenarioOverrides;
    expect((reopened.modifications[0] as ProcessHeatingModification).scenarioOverrides).toEqual(JSON.parse(JSON.stringify(savedOverrides)));
  });
});
