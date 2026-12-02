import { ChargeMaterialType } from '../../shared/models/phast/losses/chargeMaterial';
import { ExploreOpportunityCategory, Losses, PHAST } from '../models/phast';
import { EXPLORE_OPPORTUNITY_DISPLAY_NAMES, getEffectiveExploreOpportunityFlags, opportunityDiffersFromBaseline } from './opportunity-differences.util';

const C = ExploreOpportunityCategory;

const BASELINE_LOSSES: Losses = {
  flueGasLosses: [{ id: 'fg', flueGasType: 'By Volume', flueGasByVolume: { excessAirPercentage: 10, o2InFlueGas: 2, combustionAirTemperature: 60 } }],
  chargeMaterials: [{ id: 'cm', chargeMaterialType: ChargeMaterialType.Liquid, liquidChargeMaterial: { initialTemperature: 70 } }],
  openingLosses: [{ id: 'op', numberOfOpenings: 1, thickness: 9, lengthOfOpening: 10, heightOfOpening: 5, viewFactor: 0.7, emissivity: 0.9, percentTimeOpen: 20 }],
  coolingLosses: [{ id: 'co', coolingLossType: 'Liquid', liquidCoolingLoss: { flowRate: 100, initialTemperature: 70, outletTemperature: 120 } }],
  atmosphereLosses: [{ id: 'at', flowRate: 100, inletTemperature: 70, outletTemperature: 900 }],
  leakageLosses: [{ id: 'le', draftPressure: 0.1, openingArea: 3 }],
  slagLosses: [{ id: 'sl', weight: 500 }],
  wallLosses: [{ id: 'wa', surfaceTemperature: 300 }],
  fixtureLosses: [{ id: 'fx', initialTemperature: 70, feedRate: 1000, materialName: 1, specificHeat: 0.1 }],
};

const BASELINE: PHAST = {
  losses: BASELINE_LOSSES,
  operatingHours: { hoursPerYear: 8000 },
  operatingCosts: { fuelCost: 5, electrodeCost: 2 },
  systemEfficiency: 80,
};

function withLoss<K extends keyof Losses>(lossKey: K, patch: Partial<NonNullable<Losses[K]>[number]>): PHAST {
  const [entry] = BASELINE_LOSSES[lossKey] as object[];
  return { ...BASELINE, losses: { ...BASELINE_LOSSES, [lossKey]: [{ ...entry, ...patch }] } };
}

describe('opportunityDiffersFromBaseline', () => {
  const cases: [string, ExploreOpportunityCategory, PHAST][] = [
    ['excess air', C.FlueGas, withLoss('flueGasLosses', { flueGasByVolume: { ...BASELINE_LOSSES.flueGasLosses[0].flueGasByVolume, excessAirPercentage: 5 } })],
    ['combustion air temperature', C.AirTemp, withLoss('flueGasLosses', { flueGasByVolume: { ...BASELINE_LOSSES.flueGasLosses[0].flueGasByVolume, combustionAirTemperature: 400 } })],
    ['liquid charge material initial temperature', C.Material, withLoss('chargeMaterials', { liquidChargeMaterial: { initialTemperature: 300 } })],
    ['percent of time open', C.AllTimeOpen, withLoss('openingLosses', { percentTimeOpen: 10 })],
    ['opening view factor', C.Opening, withLoss('openingLosses', { viewFactor: 0.5 })],
    ['opening emissivity', C.AllEmissivity, withLoss('openingLosses', { emissivity: 0.5 })],
    ['liquid cooling outlet temperature', C.Cooling, withLoss('coolingLosses', { liquidCoolingLoss: { flowRate: 100, initialTemperature: 70, outletTemperature: 150 } })],
    ['atmosphere flow rate', C.Atmosphere, withLoss('atmosphereLosses', { flowRate: 50 })],
    ['leakage opening area', C.Leakage, withLoss('leakageLosses', { openingArea: 1 })],
    ['slag weight', C.Slag, withLoss('slagLosses', { weight: 300 })],
    ['wall surface temperature', C.Wall, withLoss('wallLosses', { surfaceTemperature: 200 })],
    ['fixture initial temperature', C.AllTemp, withLoss('fixtureLosses', { initialTemperature: 200 })],
    ['fixture material', C.Fixtures, withLoss('fixtureLosses', { materialName: 2 })],
    ['operating hours', C.Operations, { ...BASELINE, operatingHours: { hoursPerYear: 6000 } }],
    ['an Electric Arc Furnace price', C.Operations, { ...BASELINE, operatingCosts: { fuelCost: 5, electrodeCost: 3 } }],
    ['system efficiency', C.EfficiencyData, { ...BASELINE, systemEfficiency: 85 }],
  ];

  for (const [field, category, modification] of cases) {
    it(`detects a changed ${field} for ${category}`, () => {
      expect(opportunityDiffersFromBaseline(category, BASELINE, modification)).toBeTrue();
    });
  }

  it('finds no difference in any opportunity when the modification matches the baseline', () => {
    for (const category of Object.values(C)) {
      expect(opportunityDiffersFromBaseline(category, BASELINE, structuredClone(BASELINE))).withContext(category).toBeFalse();
    }
  });

  it('pairs entries saved without ids by position', () => {
    const walls = (first: number, second: number): PHAST => ({ losses: { wallLosses: [{ surfaceTemperature: first }, { surfaceTemperature: second }] } });

    expect(opportunityDiffersFromBaseline(C.Wall, walls(300, 200), walls(300, 200))).toBeFalse();
    expect(opportunityDiffersFromBaseline(C.Wall, walls(300, 200), walls(300, 150))).toBeTrue();
  });

  it('ignores fields the opportunity does not cover', () => {
    expect(opportunityDiffersFromBaseline(C.Wall, BASELINE, withLoss('atmosphereLosses', { flowRate: 50 }))).toBeFalse();
    expect(opportunityDiffersFromBaseline(C.AllTimeOpen, BASELINE, withLoss('openingLosses', { emissivity: 0.5 }))).toBeFalse();
  });
});

describe('getEffectiveExploreOpportunityFlags', () => {
  it('adds a flag with its display name for each opportunity whose fields differ', () => {
    const flags = getEffectiveExploreOpportunityFlags(undefined, BASELINE, withLoss('wallLosses', { surfaceTemperature: 200 }));

    expect(flags).toEqual({ [C.Wall]: { hasOpportunity: true, display: EXPLORE_OPPORTUNITY_DISPLAY_NAMES[C.Wall] } });
  });

  it('keeps saved flags, including one turned on without any change', () => {
    const saved = { [C.Slag]: { hasOpportunity: true, display: 'Reduce Slag' } };

    expect(getEffectiveExploreOpportunityFlags(saved, BASELINE, structuredClone(BASELINE))).toEqual(saved);
  });

  it('returns the saved flags when the scenario data is not loaded', () => {
    const saved = { [C.Slag]: { hasOpportunity: false, display: 'Reduce Slag' } };

    expect(getEffectiveExploreOpportunityFlags(saved, undefined, BASELINE)).toEqual(saved);
  });
});
