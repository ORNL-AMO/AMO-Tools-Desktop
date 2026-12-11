import { PHAST } from '../models/phast';
import { LOSS_KEYS } from '../models/views';
import { ProcessHeatingModification, ScenarioOverrides } from '../models/modification';
import { deriveScenarioOverridesFromLegacyModification, ensureLossIdsForPhast, getBaselineSnapshot, getEffectivePhast } from './scenario-merge.util';
import { pairLossEntriesForPhast } from './loss-pairing.util';

describe('getEffectivePhast', () => {
  const baseline: PHAST = {
    name: 'Baseline',
    systemEfficiency: 80,
    losses: {
      chargeMaterials: [{ id: 'material-1', name: 'Steel', chargeMaterialType: 'Solid' } as never],
      wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never],
    },
  };

  function buildModification(scenarioOverrides: ScenarioOverrides | undefined): ProcessHeatingModification {
    return { id: 'mod-1', scenarioOverrides };
  }

  it('returns baseline unchanged when there is no diff', () => {
    const effectivePhast = getEffectivePhast(baseline, buildModification(undefined));

    expect(effectivePhast).toBe(baseline);
  });

  it('overrides a top-level field present in the diff, leaving other top-level fields as baseline', () => {
    const modification = buildModification({ systemEfficiency: 90 });

    const effectivePhast = getEffectivePhast(baseline, modification);

    expect(effectivePhast.systemEfficiency).toBe(90);
    expect(effectivePhast.name).toBe('Baseline');
  });

  it('falls back to baseline losses for a diff without a snapshot', () => {
    const effectivePhast = getEffectivePhast(baseline, buildModification({ name: 'Mod 1' }));

    expect(effectivePhast.losses).toBe(baseline.losses);
  });

  it('reads every loss type from a snapshotted diff, never from baseline', () => {
    const modifiedChargeMaterials = [{ id: 'material-1', name: 'Steel (preheated)', chargeMaterialType: 'Solid' } as never];
    const modification = buildModification({ losses: { chargeMaterials: modifiedChargeMaterials } });

    const effectivePhast = getEffectivePhast(baseline, modification);

    expect(effectivePhast.losses.chargeMaterials).toBe(modifiedChargeMaterials);
    expect(effectivePhast.losses.wallLosses).toBeUndefined();
  });

  it('applies the loss-type diff even when the modification has no Explore Opportunities flags set', () => {
    const modifiedChargeMaterials = [{ id: 'material-1', name: 'Steel (preheated)', chargeMaterialType: 'Solid' } as never];
    const modification = buildModification({ losses: { chargeMaterials: modifiedChargeMaterials } });
    modification.exploreOpportunityFlags = undefined;

    const effectivePhast = getEffectivePhast(baseline, modification);

    expect(effectivePhast.losses.chargeMaterials).toBe(modifiedChargeMaterials);
  });

  it('overrides operating hours and operating costs wholesale, leaving the rest of baseline as is', () => {
    const operationsBaseline: PHAST = {
      ...baseline,
      operatingHours: { weeksPerYear: 52, daysPerWeek: 7, hoursPerDay: 24, hoursPerYear: 8736 },
      operatingCosts: { fuelCost: 3.5, steamCost: 10, electricityCost: 0.066 },
    };
    const modifiedHours = { ...operationsBaseline.operatingHours, hoursPerYear: 4000 };
    const modifiedCosts = { ...operationsBaseline.operatingCosts, fuelCost: 9 };
    const modification = buildModification({ operatingHours: modifiedHours, operatingCosts: modifiedCosts });

    const effectivePhast = getEffectivePhast(operationsBaseline, modification);

    expect(effectivePhast.operatingHours).toBe(modifiedHours);
    expect(effectivePhast.operatingCosts).toBe(modifiedCosts);
    expect(effectivePhast.losses).toBe(operationsBaseline.losses);
    expect(operationsBaseline.operatingHours.hoursPerYear).toBe(8736);
  });

  it('starts a modification without its own auxiliary equipment from baseline, keeping an emptied list empty', () => {
    const auxiliaryEquipment = [{ id: 'aux-1' } as never];
    const withEquipment = { ...baseline, auxiliaryEquipment };

    expect(getEffectivePhast(withEquipment, buildModification({ auxiliaryEquipment: undefined })).auxiliaryEquipment).toBe(auxiliaryEquipment);
    expect(getEffectivePhast(withEquipment, buildModification({ ...getBaselineSnapshot(baseline) })).auxiliaryEquipment).toBe(auxiliaryEquipment);
    expect(getEffectivePhast(withEquipment, buildModification({ auxiliaryEquipment: [] })).auxiliaryEquipment).toEqual([]);
  });

  it('stays frozen for a loss type that did not exist on baseline at snapshot time, even after baseline adds it', () => {
    let mutableBaseline: PHAST = { name: 'Baseline', losses: {} };
    const modification = buildModification({ losses: getBaselineSnapshot(mutableBaseline).losses });

    mutableBaseline = { ...mutableBaseline, losses: { ...mutableBaseline.losses, wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never] } };
    const effectivePhast = getEffectivePhast(mutableBaseline, modification);

    expect(effectivePhast.losses.wallLosses).toBeUndefined();
  });

  it('stays frozen through a JSON round trip, which drops the snapshot\'s undefined keys', () => {
    const snapshotBaseline: PHAST = { name: 'Baseline', losses: { chargeMaterials: baseline.losses.chargeMaterials } };
    const roundTripped: ScenarioOverrides = JSON.parse(JSON.stringify(getBaselineSnapshot(snapshotBaseline)));
    const grownBaseline: PHAST = { ...snapshotBaseline, systemEfficiency: 80, losses: { ...snapshotBaseline.losses, wallLosses: baseline.losses.wallLosses } };

    const effectivePhast = getEffectivePhast(grownBaseline, buildModification(roundTripped));

    expect('wallLosses' in roundTripped.losses).toBeFalse();
    expect(effectivePhast.losses.wallLosses).toBeUndefined();
    expect(effectivePhast.systemEfficiency).toBeUndefined();
    expect(effectivePhast.losses.chargeMaterials).toEqual(baseline.losses.chargeMaterials);
  });
});

describe('deriveScenarioOverridesFromLegacyModification', () => {
  const baseline: PHAST = {
    name: 'Baseline',
    systemEfficiency: 80,
    losses: {
      chargeMaterials: [{ id: 'material-1', name: 'Steel', chargeMaterialType: 'Solid' } as never],
      wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never],
    },
  };

  it('captures a changed top-level scalar field, omitting unchanged non-calc top-level fields', () => {
    const modificationPhast: PHAST = { ...baseline, equipmentNotes: 'Preheated' };

    const overrides = deriveScenarioOverridesFromLegacyModification(modificationPhast, baseline);

    expect(overrides.equipmentNotes).toBe('Preheated');
    expect(overrides.name).toBeUndefined();
    expect('name' in overrides).toBe(false);
  });

  it('captures every loss type unconditionally, not just the one that changed', () => {
    const modifiedChargeMaterials = [{ id: 'material-1', name: 'Steel (preheated)', chargeMaterialType: 'Solid' } as never];
    const modificationPhast: PHAST = {
      ...baseline,
      losses: { ...baseline.losses, chargeMaterials: modifiedChargeMaterials },
    };

    const overrides = deriveScenarioOverridesFromLegacyModification(modificationPhast, baseline);

    expect(overrides.losses.chargeMaterials).toEqual(modifiedChargeMaterials);
    expect(overrides.losses.wallLosses).toEqual(baseline.losses.wallLosses);
  });

  it('always captures calc-relevant fields even when identical to baseline', () => {
    const modificationPhast: PHAST = JSON.parse(JSON.stringify(baseline));

    const overrides = deriveScenarioOverridesFromLegacyModification(modificationPhast, baseline);

    expect(overrides.losses.chargeMaterials).toEqual(baseline.losses.chargeMaterials);
    expect(overrides.losses.wallLosses).toEqual(baseline.losses.wallLosses);
    expect(Object.keys(overrides.losses).length).toBe(LOSS_KEYS.length);
    expect(overrides.systemEfficiency).toBe(baseline.systemEfficiency);
    expect('name' in overrides).toBe(false);
  });

  it('always captures auxiliary equipment, as a copy, even when identical to baseline', () => {
    const auxiliaryEquipment = [{ id: 'aux-1', name: 'Fan' } as never];
    const modificationPhast: PHAST = { ...baseline, auxiliaryEquipment };

    const overrides = deriveScenarioOverridesFromLegacyModification(modificationPhast, { ...baseline, auxiliaryEquipment });

    expect(overrides.auxiliaryEquipment).toEqual(auxiliaryEquipment);
    expect(overrides.auxiliaryEquipment).not.toBe(auxiliaryEquipment);
  });

  it('returns an empty object when the modification has no phast clone at all', () => {
    const overrides = deriveScenarioOverridesFromLegacyModification(undefined, baseline);

    expect(overrides).toEqual({});
  });

  it('round-trips: getEffectivePhast(baseline, { scenarioOverrides: deriveScenarioOverridesFromLegacyModification(modification.phast, baseline) }) reproduces the legacy modification phast', () => {
    const modifiedChargeMaterials = [{ id: 'material-1', name: 'Steel (preheated)', chargeMaterialType: 'Solid' } as never];
    const legacyModificationPhast: PHAST = {
      ...baseline,
      name: 'Scenario 1',
      systemEfficiency: 85,
      losses: { ...baseline.losses, chargeMaterials: modifiedChargeMaterials },
    };

    const scenarioOverrides: ScenarioOverrides = deriveScenarioOverridesFromLegacyModification(legacyModificationPhast, baseline);
    const modification: ProcessHeatingModification = { id: 'mod-1', scenarioOverrides };
    const effectivePhast = getEffectivePhast(baseline, modification);

    expect(effectivePhast.name).toBe(legacyModificationPhast.name);
    expect(effectivePhast.systemEfficiency).toBe(legacyModificationPhast.systemEfficiency);
    expect(effectivePhast.losses.chargeMaterials).toEqual(legacyModificationPhast.losses.chargeMaterials);
  });
});

describe('ensureLossIdsForPhast', () => {
  it('backfills a missing id on a baseline wall loss', () => {
    const phast: PHAST = { losses: { wallLosses: [{ surfaceArea: 100 } as never] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.wallLosses[0].id).toBeTruthy();
  });

  it('backfills a missing id on a baseline extended surface', () => {
    const phast: PHAST = { losses: { extendedSurfaces: [{ surfaceArea: 50 } as never] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.extendedSurfaces[0].id).toBeTruthy();
  });

  it('backfills a missing id on a baseline atmosphere loss', () => {
    const phast: PHAST = { losses: { atmosphereLosses: [{ flowRate: 1000 }] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.atmosphereLosses[0].id).toBeTruthy();
  });

  it('backfills a missing id on a baseline flue gas entry', () => {
    const phast: PHAST = { losses: { flueGasLosses: [{ flueGasType: 'By Volume' }] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.flueGasLosses[0].id).toBeTruthy();
  });

  it('aligns a legacy modification atmosphere override to baseline ids by position', () => {
    const modification: ProcessHeatingModification = {
      id: 'mod-1',
      scenarioOverrides: { losses: { atmosphereLosses: [{ flowRate: 1000 }, { flowRate: 500 }] } },
    };
    const phast: PHAST = {
      losses: { atmosphereLosses: [{ flowRate: 1000 }, { flowRate: 2000 }] },
      modifications: [modification],
    };

    const migrated = ensureLossIdsForPhast(phast);
    const migratedModification = migrated.modifications[0] as unknown as ProcessHeatingModification;
    const [baselineFirst, baselineSecond] = migrated.losses.atmosphereLosses;
    const [overrideFirst, overrideSecond] = migratedModification.scenarioOverrides.losses.atmosphereLosses;

    expect(overrideFirst.id).toBe(baselineFirst.id);
    expect(overrideSecond.id).toBe(baselineSecond.id);
  });

  describe('baseline entries whose ids legacy dropped', () => {
    function savedHere(wallLosses: { id: string; surfaceArea: number }[]): ProcessHeatingModification {
      return { id: 'mod-1', scenarioOverrides: { losses: { wallLosses } } };
    }

    it('takes the ids of a same-length modification list by position, so pairing adds no entries', () => {
      const phast: PHAST = {
        losses: { wallLosses: [{ surfaceArea: 100 }, { surfaceArea: 200 }] },
        modifications: [savedHere([{ id: 'wall-1', surfaceArea: 90 }, { id: 'wall-2', surfaceArea: 180 }])],
      };

      const paired = pairLossEntriesForPhast(ensureLossIdsForPhast(phast));
      const modification = paired.modifications[0] as unknown as ProcessHeatingModification;

      expect(paired.losses.wallLosses).toEqual([{ id: 'wall-1', surfaceArea: 100 }, { id: 'wall-2', surfaceArea: 200 }]);
      expect(modification.scenarioOverrides.losses.wallLosses.map(loss => loss.id)).toEqual(['wall-1', 'wall-2']);
    });

    it('gives fresh ids when no modification list has the same length', () => {
      const phast: PHAST = {
        losses: { wallLosses: [{ surfaceArea: 100 }, { surfaceArea: 200 }] },
        modifications: [savedHere([{ id: 'wall-1', surfaceArea: 90 }])],
      };

      const ids = ensureLossIdsForPhast(phast).losses.wallLosses.map(loss => loss.id);

      expect(ids.every(id => id && id !== 'wall-1')).toBeTrue();
    });

    it('does not take an id another baseline entry already has', () => {
      const phast: PHAST = {
        losses: { wallLosses: [{ id: 'wall-2', surfaceArea: 100 }, { surfaceArea: 200 }] },
        modifications: [savedHere([{ id: 'wall-1', surfaceArea: 90 }, { id: 'wall-2', surfaceArea: 180 }])],
      };

      const [first, second] = ensureLossIdsForPhast(phast).losses.wallLosses;

      expect(first.id).toBe('wall-2');
      expect(second.id).toBeTruthy();
      expect(second.id).not.toBe('wall-2');
    });
  });

  it('backfills a missing id on a baseline fixture loss', () => {
    const phast: PHAST = { losses: { fixtureLosses: [{ feedRate: 500 }] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.fixtureLosses[0].id).toBeTruthy();
  });

  it('backfills a missing id on a baseline cooling loss', () => {
    const phast: PHAST = { losses: { coolingLosses: [{ coolingLossType: 'Gas', gasCoolingLoss: { flowRate: 100 } }] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.coolingLosses[0].id).toBeTruthy();
  });

  it('backfills a missing id on a baseline leakage loss', () => {
    const phast: PHAST = { losses: { leakageLosses: [{ draftPressure: 0.1 }] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.leakageLosses[0].id).toBeTruthy();
  });

  it('backfills a missing id on a baseline auxiliary power loss', () => {
    const phast: PHAST = { losses: { auxiliaryPowerLosses: [{ motorPhase: 3 }] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.auxiliaryPowerLosses[0].id).toBeTruthy();
  });

  it('backfills a missing id on a baseline energy input exhaust gas loss', () => {
    const phast: PHAST = { losses: { energyInputExhaustGasLoss: [{ totalHeatInput: 2 }] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.energyInputExhaustGasLoss[0].id).toBeTruthy();
  });

  it('backfills missing ids on baseline slag, energy input EAF, and exhaust gas EAF losses', () => {
    const phast: PHAST = { losses: { slagLosses: [{ weight: 1 }], energyInputEAF: [{ otherFuels: 1 }], exhaustGasEAF: [{ CO: 1 }] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.slagLosses[0].id).toBeTruthy();
    expect(migrated.losses.energyInputEAF[0].id).toBeTruthy();
    expect(migrated.losses.exhaustGasEAF[0].id).toBeTruthy();
  });

  it('backfills a missing id on a baseline other loss', () => {
    const phast: PHAST = { losses: { otherLosses: [{ description: 'Other', heatLoss: 5 }] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.otherLosses[0].id).toBeTruthy();
  });

  it('aligns a legacy modification other loss override to baseline ids by position', () => {
    const modification: ProcessHeatingModification = {
      id: 'mod-1',
      scenarioOverrides: { losses: { otherLosses: [{ description: 'Other', heatLoss: 7 }] } },
    };
    const phast: PHAST = {
      losses: { otherLosses: [{ description: 'Other', heatLoss: 5 }] },
      modifications: [modification],
    };

    const migrated = ensureLossIdsForPhast(phast);
    const migratedModification = migrated.modifications[0] as unknown as ProcessHeatingModification;

    expect(migratedModification.scenarioOverrides.losses.otherLosses[0].id).toBe(migrated.losses.otherLosses[0].id);
  });

  it('backfills missing ids on baseline charge materials and aligns a legacy modification override to them by position', () => {
    const modification: ProcessHeatingModification = {
      id: 'mod-1',
      scenarioOverrides: { losses: { chargeMaterials: [{ name: 'Steel' }, { name: 'Aluminum (preheated)' }] } },
    };
    const phast: PHAST = {
      losses: { chargeMaterials: [{ name: 'Steel' }, { name: 'Aluminum' }] },
      modifications: [modification],
    };

    const migrated = ensureLossIdsForPhast(phast);
    const migratedModification = migrated.modifications[0] as unknown as ProcessHeatingModification;
    const [baselineFirst, baselineSecond] = migrated.losses.chargeMaterials;
    const [overrideFirst, overrideSecond] = migratedModification.scenarioOverrides.losses.chargeMaterials;

    expect(baselineFirst.id).toBeTruthy();
    expect(baselineSecond.id).toBeTruthy();
    expect(overrideFirst.id).toBe(baselineFirst.id);
    expect(overrideSecond.id).toBe(baselineSecond.id);
  });

  it('re-keys modification charge materials saved under ids unrelated to baseline by position', () => {
    const modification: ProcessHeatingModification = {
      id: 'mod-1',
      scenarioOverrides: { losses: { chargeMaterials: [{ id: 'mod-a', name: 'Steel' }, { id: 'mod-b', name: 'Aluminum' }] } },
    };
    const phast: PHAST = {
      losses: { chargeMaterials: [{ id: 'base-a', name: 'Steel' }, { id: 'base-b', name: 'Aluminum' }] },
      modifications: [modification],
    };

    const migrated = ensureLossIdsForPhast(phast);
    const migratedModification = migrated.modifications[0] as unknown as ProcessHeatingModification;

    expect(migratedModification.scenarioOverrides.losses.chargeMaterials.map(material => material.id)).toEqual(['base-a', 'base-b']);
  });

  it('leaves modification charge material ids alone when any of them already matches baseline', () => {
    const chargeMaterials = [{ id: 'base-a', name: 'Steel' }, { id: 'mod-b', name: 'Aluminum' }];
    const modification: ProcessHeatingModification = { id: 'mod-1', scenarioOverrides: { losses: { chargeMaterials } } };
    const phast: PHAST = {
      losses: { chargeMaterials: [{ id: 'base-a', name: 'Steel' }, { id: 'base-b', name: 'Aluminum' }] },
      modifications: [modification],
    };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated).toBe(phast);
  });

  it('does not re-key unrelated ids for loss types that can be added or removed per modification', () => {
    const wallLosses = [{ id: 'mod-wall', surfaceArea: 300 }] as never;
    const modification: ProcessHeatingModification = { id: 'mod-1', scenarioOverrides: { losses: { wallLosses } } };
    const phast: PHAST = {
      losses: { wallLosses: [{ id: 'base-wall', surfaceArea: 100 } as never] },
      modifications: [modification],
    };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated).toBe(phast);
  });

  it('assigns distinct ids to multiple id-less wall losses instead of leaving them all undefined', () => {
    const phast: PHAST = {
      losses: { wallLosses: [{ surfaceArea: 100 } as never, { surfaceArea: 200 } as never] },
    };

    const migrated = ensureLossIdsForPhast(phast);
    const [first, second] = migrated.losses.wallLosses;

    expect(first.id).toBeTruthy();
    expect(second.id).toBeTruthy();
    expect(first.id).not.toBe(second.id);
  });

  it('aligns a legacy modification override to baseline ids by position instead of leaving it id-less', () => {
    const modification: ProcessHeatingModification = {
      id: 'mod-1',
      scenarioOverrides: { losses: { wallLosses: [{ surfaceArea: 100 }, { surfaceArea: 999 }] as never } },
    };
    const phast: PHAST = {
      losses: { wallLosses: [{ surfaceArea: 100 } as never, { surfaceArea: 200 } as never] },
      modifications: [modification],
    };

    const migrated = ensureLossIdsForPhast(phast);
    const migratedModification = migrated.modifications[0] as unknown as ProcessHeatingModification;
    const [baselineFirst, baselineSecond] = migrated.losses.wallLosses;
    const [overrideFirst, overrideSecond] = migratedModification.scenarioOverrides.losses.wallLosses;

    expect(overrideFirst.id).toBe(baselineFirst.id);
    expect(overrideSecond.id).toBe(baselineSecond.id);
  });

  it('leaves ids already present untouched', () => {
    const phast: PHAST = { losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never] } };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated.losses.wallLosses[0].id).toBe('wall-1');
  });

  it('returns the same phast reference when nothing needs backfilling', () => {
    const modification: ProcessHeatingModification = { id: 'mod-1', scenarioOverrides: { systemEfficiency: 90 } };
    const phast: PHAST = {
      losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never] },
      modifications: [modification],
    };

    const migrated = ensureLossIdsForPhast(phast);

    expect(migrated).toBe(phast);
  });
});
