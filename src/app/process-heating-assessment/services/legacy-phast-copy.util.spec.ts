import { ExploreOpportunityCategory, PHAST } from '../models/phast';
import { LegacyModification, ProcessHeatingModification } from '../models/modification';
import { fingerprintLegacyCopy, toLegacyModificationCopy, withLegacyCopies } from './legacy-phast-copy.util';

const LEGACY_FLAG_FIELDS = [
  'exploreOppsShowFlueGas', 'exploreOppsShowAirTemp', 'exploreOppsShowMaterial', 'exploreOppsShowAllTimeOpen', 'exploreOppsShowOpening',
  'exploreOppsShowAllEmissivity', 'exploreOppsShowCooling', 'exploreOppsShowAtmosphere', 'exploreOppsShowOperations', 'exploreOppsShowLeakage',
  'exploreOppsShowSlag', 'exploreOppsShowEfficiencyData', 'exploreOppsShowWall', 'exploreOppsShowAllTemp', 'exploreOppsShowFixtures',
];
const NO_OPPORTUNITY = { hasOpportunity: false, display: '' };

function buildBaseline(modifications: ProcessHeatingModification[]): PHAST {
  return {
    name: 'Baseline',
    systemEfficiency: 80,
    setupDone: true,
    selectedModificationId: 'm1',
    valid: { isValid: true } as never,
    auxEquipment: [{ name: 'Fan' } as never],
    auxiliaryEquipment: [{ id: 'aux-1' } as never],
    losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never], auxiliaryPowerLosses: [{ id: 'aux-power-1', supplyVoltage: 480 } as never] },
    modifications,
  };
}

const snapshotModification: ProcessHeatingModification = {
  id: 'm1',
  scenarioOverrides: {
    name: 'Mod 1',
    systemEfficiency: 90,
    losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 50 } as never], auxiliaryPowerLosses: [{ id: 'aux-power-1', supplyVoltage: 480 } as never] },
  },
};

describe('toLegacyModificationCopy', () => {
  it('copies the effective modification, without the baseline-only and auxiliary equipment fields', () => {
    const baseline = buildBaseline([snapshotModification]);

    const { phast } = toLegacyModificationCopy(baseline, snapshotModification);

    expect(phast.name).toBe('Mod 1');
    expect(phast.systemEfficiency).toBe(90);
    expect(phast.losses.wallLosses[0].surfaceArea).toBe(50);
    expect(phast.losses.auxiliaryPowerLosses.length).toBe(1);
    ['modifications', 'selectedModificationId', 'setupDone', 'valid', 'auxEquipment', 'auxiliaryEquipment'].forEach(field =>
      expect(Object.keys(phast)).not.toContain(field));
  });

  it('writes every legacy flag field, with the flags the legacy module would turn on itself', () => {
    const baseline = buildBaseline([snapshotModification]);

    const copy = toLegacyModificationCopy(baseline, snapshotModification) as Record<string, unknown>;

    LEGACY_FLAG_FIELDS.forEach(field => expect(copy[field]).withContext(field).toBeDefined());
    expect(copy['exploreOppsShowEfficiencyData']).toEqual({ hasOpportunity: true, display: 'Improve Furnace Efficiency' });
    expect(copy['exploreOppsShowFlueGas']).toEqual(NO_OPPORTUNITY);
    expect(copy['exploreOpportunities']).toBeTrue();
  });

  it('carries a flag the user turned on', () => {
    const flag = { hasOpportunity: true, display: 'Reduce flue gas' };
    const modification: ProcessHeatingModification = { ...snapshotModification, exploreOpportunityFlags: { [ExploreOpportunityCategory.FlueGas]: flag } };

    const copy = toLegacyModificationCopy(buildBaseline([modification]), modification);

    expect(copy.exploreOppsShowFlueGas).toEqual(flag);
  });

  it("keeps legacy's Modify Conditions mark on a migrated modification with an opportunity turned on", () => {
    const modification: LegacyModification = {
      ...snapshotModification,
      exploreOpportunities: false,
      exploreOpportunityFlags: { [ExploreOpportunityCategory.FlueGas]: { hasOpportunity: true, display: 'Reduce flue gas' } },
    };

    const copy = toLegacyModificationCopy(buildBaseline([modification]), modification);

    expect(copy.exploreOpportunities).toBeFalse();
  });

  it('marks a modification whose flags are all turned off as not from Explore Opportunities', () => {
    const allOff = Object.fromEntries(Object.values(ExploreOpportunityCategory).map(category => [category, NO_OPPORTUNITY]));
    const modification: ProcessHeatingModification = { id: 'm1', scenarioOverrides: { name: 'Same as baseline' }, exploreOpportunityFlags: allOff };

    const copy = toLegacyModificationCopy(buildBaseline([modification]), modification);

    expect(copy.exploreOpportunities).toBeFalse();
  });

  it('marks a modification without any opportunity as not from Explore Opportunities', () => {
    const modification: ProcessHeatingModification = { id: 'm1', scenarioOverrides: { name: 'Same as baseline' } };

    const copy = toLegacyModificationCopy(buildBaseline([modification]), modification);

    expect(copy.exploreOpportunities).toBeFalse();
    expect(copy.exploreOppsShowWall).toEqual(NO_OPPORTUNITY);
  });
});

describe('withLegacyCopies', () => {
  it('gives every modification a legacy copy and its fingerprint, leaving the baseline as is', () => {
    const created: ProcessHeatingModification = { id: 'm2', scenarioOverrides: { name: 'Created here' } };
    const baseline = buildBaseline([snapshotModification, created]);

    const saved = withLegacyCopies(baseline);
    const modifications = saved.modifications as LegacyModification[];

    expect(saved.losses).toBe(baseline.losses);
    expect(saved.auxiliaryEquipment).toBe(baseline.auxiliaryEquipment);
    expect(modifications.map(modification => modification.phast.name)).toEqual(['Mod 1', 'Created here']);
    modifications.forEach(modification => {
      expect(modification.scenarioOverrides).toBeDefined();
      expect(modification.legacyCopyFingerprint).toEqual(fingerprintLegacyCopy(modification));
    });
  });

  it('never nests the modification list inside a copy, however many times it is saved', () => {
    const saved = withLegacyCopies(withLegacyCopies(buildBaseline([snapshotModification])));

    expect(Object.keys((saved.modifications[0] as LegacyModification).phast)).not.toContain('modifications');
  });

  it('returns the same data when there are no modifications', () => {
    const baseline = buildBaseline([]);

    expect(withLegacyCopies(baseline)).toBe(baseline);
  });
});

describe('fingerprintLegacyCopy', () => {
  // A JSON copy, since the legacy copy shares its loss arrays with the modification it was built from.
  const copy = (): LegacyModification => JSON.parse(JSON.stringify({ id: 'm1', ...toLegacyModificationCopy(buildBaseline([snapshotModification]), snapshotModification) }));

  it('stays the same through a JSON round trip and with the keys in another order', () => {
    const original = copy();
    const reordered = JSON.parse(JSON.stringify(original));
    reordered.phast = Object.fromEntries(Object.entries(reordered.phast).reverse());

    expect(fingerprintLegacyCopy(reordered)).toEqual(fingerprintLegacyCopy(original));
  });

  it('ignores the validity legacy sets on save', () => {
    const savedByLegacy = copy();
    savedByLegacy.phast.valid = { isValid: false } as never;

    expect(fingerprintLegacyCopy(savedByLegacy)).toEqual(fingerprintLegacyCopy(copy()));
  });

  it('changes the phast hash only, when a value in the copy changes', () => {
    const edited = copy();
    edited.phast.losses.wallLosses[0].surfaceArea = 60;

    const before = fingerprintLegacyCopy(copy());
    const after = fingerprintLegacyCopy(edited);
    expect(after.phast).not.toBe(before.phast);
    expect(after.exploreFlags).toBe(before.exploreFlags);
  });

  it('changes the flags hash only, when a flag changes', () => {
    const edited = copy();
    edited.exploreOppsShowWall = { hasOpportunity: true, display: 'Reduce wall losses' };

    const before = fingerprintLegacyCopy(copy());
    const after = fingerprintLegacyCopy(edited);
    expect(after.exploreFlags).not.toBe(before.exploreFlags);
    expect(after.phast).toBe(before.phast);
  });
});
