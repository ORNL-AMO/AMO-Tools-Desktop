import { PHAST } from '../../shared/models/phast/phast';
import { Settings } from '../../shared/models/settings';

export const FUEL_FIRED_SETTINGS = {
  energySourceType: 'Fuel', energyResultUnit: 'MMBtu', unitsOfMeasure: 'Imperial', emissionsUnit: 'Imperial', currency: '$',
} as Settings;

export const EAF_SETTINGS = {
  ...FUEL_FIRED_SETTINGS, energySourceType: 'Electricity', furnaceType: 'Electric Arc Furnace (EAF)', energyResultUnit: 'kWh',
} as Settings;

export const ELECTRIC_INFRARED = { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' };
export const ELECTRIC_ARC_FURNACE = { energySourceType: 'Electricity', furnaceType: 'Electric Arc Furnace (EAF)' };

/**
 * Test fixture for the legacy report and rollup: a baseline in the converted legacy shape whose modifications are on
 * other energy sources than the baseline, as `toLegacyPhastAssessment` produces them.
 * @param energySources each modification's own energy source, in order
 * @returns a new copy each call, so tests can change it freely
 */
export function buildSwitchedPhast(...energySources: Array<{ energySourceType: string, furnaceType: string }>): PHAST {
  return {
    name: 'Baseline',
    losses: {},
    operatingHours: { hoursPerYear: 8000 },
    operatingCosts: { fuelCost: 5, electricityCost: 0.1, steamCost: 7 },
    modifications: energySources.map((energySource, index) => ({
      id: `mod-${index}`,
      energySource,
      phast: { name: `Mod ${index}`, losses: {}, operatingHours: { hoursPerYear: 8000 }, operatingCosts: { fuelCost: 5, electricityCost: 0.1, steamCost: 7 } },
    })),
  } as PHAST;
}
