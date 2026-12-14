import { PHAST } from '../models/phast';
import { LegacyModification, ProcessHeatingModification } from '../models/modification';
import { migrateLegacyPhast } from './legacy-phast-migration.util';
import { withLegacyCopies } from './legacy-phast-copy.util';

function buildBaseline(modifications: LegacyModification[]): PHAST {
  return {
    name: 'Baseline',
    systemEfficiency: 80,
    auxiliaryEquipment: [{ id: 'aux-1' } as never],
    losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 100 } as never, { id: 'wall-2', surfaceArea: 200 } as never] },
    modifications,
  };
}

const savedHere = (): LegacyModification => ({
  id: 'm1',
  scenarioOverrides: {
    name: 'Mod 1',
    systemEfficiency: 90,
    auxiliaryEquipment: [{ id: 'aux-1', name: 'Fan' } as never],
    losses: { wallLosses: [{ id: 'wall-1', surfaceArea: 50 } as never, { id: 'wall-2', surfaceArea: 200 } as never] },
  },
});

/** The assessment as this module saved it, then as the legacy module wrote it back after `edit`. */
function editedInLegacy(edit: (modification: LegacyModification) => void): PHAST {
  const saved: PHAST = JSON.parse(JSON.stringify(withLegacyCopies(buildBaseline([savedHere()]))));
  edit(saved.modifications[0] as LegacyModification);
  return saved;
}

function migratedModification(phast: PHAST): ProcessHeatingModification {
  return migrateLegacyPhast(phast, 'Imperial').modifications[0] as ProcessHeatingModification;
}

describe('migrateLegacyPhast', () => {
  it('derives overrides and flags for a modification only the legacy module has saved', () => {
    const flag = { hasOpportunity: true, display: 'Reduce wall losses' };
    const modification = migratedModification(buildBaseline([{ id: 'm1', exploreOppsShowWall: flag, phast: { name: 'Mod 1', systemEfficiency: 85 } }]));

    expect(modification.scenarioOverrides.systemEfficiency).toBe(85);
    expect(modification.exploreOpportunityFlags.wall).toEqual(flag);
  });

  it('leaves a modification this module saved before keeping the legacy copy current as is', () => {
    const modification: LegacyModification = { ...savedHere(), phast: { name: 'Stale', systemEfficiency: 70 } };

    expect(migratedModification(buildBaseline([modification]))).toBe(modification);
  });

  it('leaves a modification whose legacy copy is as this module wrote it as is', () => {
    const saved = editedInLegacy(modification => modification.phast.valid = { isValid: true } as never);

    expect(migratedModification(saved)).toBe(saved.modifications[0] as ProcessHeatingModification);
  });

  it('re-derives the overrides from a legacy copy the legacy module edited, keeping its auxiliary equipment', () => {
    const saved = editedInLegacy(modification => modification.phast.systemEfficiency = 95);

    const modification = migratedModification(saved);

    expect(modification.scenarioOverrides.systemEfficiency).toBe(95);
    expect(modification.scenarioOverrides.name).toBe('Mod 1');
    expect(modification.scenarioOverrides.auxiliaryEquipment).toEqual([{ id: 'aux-1', name: 'Fan' } as never]);
    expect(Object.keys(modification.scenarioOverrides)).not.toContain('valid');
    expect(modification.exploreOpportunityFlags).toEqual((saved.modifications[0] as ProcessHeatingModification).exploreOpportunityFlags);
  });

  it('restores the loss ids the legacy module dropped, by position', () => {
    const saved = editedInLegacy(modification => modification.phast.losses.wallLosses.forEach(loss => delete loss.id));

    const modification = migratedModification(saved);

    expect(modification.scenarioOverrides.losses.wallLosses.map(loss => loss.id)).toEqual(['wall-1', 'wall-2']);
  });

  it('re-derives only the flags when the legacy module changed only a flag', () => {
    const flag = { hasOpportunity: true, display: 'Reduce wall losses' };
    const saved = editedInLegacy(modification => modification.exploreOppsShowWall = flag);
    const savedOverrides = (saved.modifications[0] as ProcessHeatingModification).scenarioOverrides;

    const modification = migratedModification(saved);

    expect(modification.exploreOpportunityFlags.wall).toEqual(flag);
    expect(modification.scenarioOverrides).toBe(savedOverrides);
  });
});
