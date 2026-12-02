import { SavingsOpportunity } from '../../shared/models/explore-opps';
import { ChargeMaterial, ChargeMaterialType } from '../../shared/models/phast/losses/chargeMaterial';
import { CoolingLoss } from '../../shared/models/phast/losses/coolingLoss';
import { FlueGas } from '../../shared/models/phast/losses/flueGas';
import { OperatingCosts } from '../../shared/models/operations';
import { isLiquidMedium } from '../heat-balance/losses/cooling/cooling-form.service';
import { ExploreOpportunityCategory, Losses, PHAST } from '../models/phast';
import { getActiveFlueGas } from './flue-gas-opportunity-fields';

export type ExploreOpportunityFlags = Partial<Record<ExploreOpportunityCategory, SavingsOpportunity>>;

export const EXPLORE_OPPORTUNITY_DISPLAY_NAMES: Record<ExploreOpportunityCategory, string> = {
  [ExploreOpportunityCategory.FlueGas]: 'Maintain Optimum Air/Fuel Ratio or Recommended O<sub>2</sub> Level in Flue Gas',
  [ExploreOpportunityCategory.AirTemp]: 'Preheat Combustion Air',
  [ExploreOpportunityCategory.Material]: 'Preheat Charge Material',
  [ExploreOpportunityCategory.AllTimeOpen]: 'Minimize the Time Furnace Doors are Open',
  [ExploreOpportunityCategory.Opening]: 'Minimize Opening Size or Install Tunnel-like Extensions',
  [ExploreOpportunityCategory.AllEmissivity]: 'Install Curtains or Radiation Shields to Reduce Opening Losses',
  [ExploreOpportunityCategory.Cooling]: 'Optimize or Improve Furnace Cooling System',
  [ExploreOpportunityCategory.Atmosphere]: 'Optimize Furnace Atmosphere Makeup System',
  [ExploreOpportunityCategory.Operations]: 'Adjust Operational Data',
  [ExploreOpportunityCategory.Leakage]: 'Control and Optimize Furnace Pressure',
  [ExploreOpportunityCategory.Slag]: 'Reduce Slag',
  [ExploreOpportunityCategory.EfficiencyData]: 'Improve Furnace Efficiency',
  [ExploreOpportunityCategory.Wall]: 'Add / Improve Wall Insulation',
  [ExploreOpportunityCategory.AllTemp]: 'Avoid Fixture Cooling',
  [ExploreOpportunityCategory.Fixtures]: 'Improve Materials Handling',
};

type LossItem<K extends keyof Losses> = NonNullable<Losses[K]>[number];

/** The loss type an opportunity edits and the fields it can change, matching the fields its Explore Opportunities form resets. */
interface LossOpportunityFields<K extends keyof Losses> {
  lossKey: K;
  fields: ((item: LossItem<K>) => unknown)[];
}

function chargeMaterialInitialTemperature(material: ChargeMaterial): number | undefined {
  switch (material.chargeMaterialType) {
    case ChargeMaterialType.Liquid:
      return material.liquidChargeMaterial?.initialTemperature;
    case ChargeMaterialType.Gas:
      return material.gasChargeMaterial?.initialTemperature;
    default:
      return material.solidChargeMaterial?.initialTemperature;
  }
}

function coolingMedium(loss: CoolingLoss) {
  return isLiquidMedium(loss.coolingLossType) ? loss.liquidCoolingLoss : loss.gasCoolingLoss;
}

/** Gas cooling stores its outlet as `finalTemperature`; liquid uses `outletTemperature`. */
function coolingOutletTemperature(loss: CoolingLoss): number | undefined {
  return isLiquidMedium(loss.coolingLossType) ? loss.liquidCoolingLoss?.outletTemperature : loss.gasCoolingLoss?.finalTemperature;
}

const flueGasValue = (field: 'excessAirPercentage' | 'o2InFlueGas' | 'combustionAirTemperature') =>
  (loss: FlueGas) => getActiveFlueGas(loss)?.[field];

/** Types each entry's field readers against its own loss type, then widens it for the lookup table. */
function lossFields<K extends keyof Losses>(lossKey: K, fields: ((item: LossItem<K>) => unknown)[]): LossOpportunityFields<keyof Losses> {
  return { lossKey, fields } as unknown as LossOpportunityFields<keyof Losses>;
}

const LOSS_OPPORTUNITY_FIELDS: { [C in ExploreOpportunityCategory]?: LossOpportunityFields<keyof Losses> } = {
  [ExploreOpportunityCategory.FlueGas]: lossFields('flueGasLosses', [flueGasValue('excessAirPercentage'), flueGasValue('o2InFlueGas')]),
  [ExploreOpportunityCategory.AirTemp]: lossFields('flueGasLosses', [flueGasValue('combustionAirTemperature')]),
  [ExploreOpportunityCategory.Material]: lossFields('chargeMaterials', [chargeMaterialInitialTemperature]),
  [ExploreOpportunityCategory.AllTimeOpen]: lossFields('openingLosses', [loss => loss.percentTimeOpen]),
  [ExploreOpportunityCategory.Opening]: lossFields(
    'openingLosses',
    [loss => loss.numberOfOpenings, loss => loss.thickness, loss => loss.lengthOfOpening, loss => loss.heightOfOpening, loss => loss.viewFactor],
  ),
  [ExploreOpportunityCategory.AllEmissivity]: lossFields('openingLosses', [loss => loss.emissivity]),
  [ExploreOpportunityCategory.Cooling]: lossFields(
    'coolingLosses',
    [loss => coolingMedium(loss)?.flowRate, loss => coolingMedium(loss)?.initialTemperature, coolingOutletTemperature],
  ),
  [ExploreOpportunityCategory.Atmosphere]: lossFields(
    'atmosphereLosses',
    [loss => loss.flowRate, loss => loss.inletTemperature, loss => loss.outletTemperature],
  ),
  [ExploreOpportunityCategory.Leakage]: lossFields('leakageLosses', [loss => loss.draftPressure, loss => loss.openingArea]),
  [ExploreOpportunityCategory.Slag]: lossFields('slagLosses', [loss => loss.weight]),
  [ExploreOpportunityCategory.Wall]: lossFields('wallLosses', [loss => loss.surfaceTemperature]),
  [ExploreOpportunityCategory.AllTemp]: lossFields('fixtureLosses', [loss => loss.initialTemperature]),
  [ExploreOpportunityCategory.Fixtures]: lossFields(
    'fixtureLosses',
    [loss => loss.feedRate, loss => loss.materialName, loss => loss.specificHeat],
  ),
};

const OPERATING_COST_KEYS: (keyof OperatingCosts)[] = ['fuelCost', 'steamCost', 'electricityCost', 'coalCarbonCost', 'electrodeCost', 'otherFuelCost'];

/** Entries saved before ids were backfilled (data read outside this module) have none, so those pair by position. */
function lossFieldsDiffer<K extends keyof Losses>({ lossKey, fields }: LossOpportunityFields<K>, baseline: PHAST, modification: PHAST): boolean {
  const modificationItems = (modification.losses?.[lossKey] ?? []) as (LossItem<K> & { id?: string })[];
  return ((baseline.losses?.[lossKey] ?? []) as (LossItem<K> & { id?: string })[]).some((baselineItem, index) => {
    const counterpart = baselineItem.id === undefined
      ? modificationItems[index]
      : modificationItems.find(item => item.id === baselineItem.id);
    const modificationItem = counterpart ?? baselineItem;
    return fields.some(field => field(baselineItem) !== field(modificationItem));
  });
}

/**
 * Whether a modification changes any field an opportunity covers, so the opportunity counts as selected even when
 * the change was made outside Explore Opportunities, e.g. in Expert View.
 * @param category the opportunity
 * @param baseline the baseline
 * @param modification the modification's effective data
 * @returns whether any covered field differs from the baseline
 */
export function opportunityDiffersFromBaseline(category: ExploreOpportunityCategory, baseline: PHAST, modification: PHAST): boolean {
  if (category === ExploreOpportunityCategory.Operations) {
    return baseline.operatingHours?.hoursPerYear !== modification.operatingHours?.hoursPerYear
      || OPERATING_COST_KEYS.some(key => baseline.operatingCosts?.[key] !== modification.operatingCosts?.[key]);
  }
  if (category === ExploreOpportunityCategory.EfficiencyData) {
    return baseline.systemEfficiency !== modification.systemEfficiency;
  }
  const lossFields = LOSS_OPPORTUNITY_FIELDS[category];
  return !!lossFields && lossFieldsDiffer(lossFields, baseline, modification);
}

/**
 * The legacy module turns an opportunity on whenever the modification differs from the baseline in its fields;
 * a flag the user turned on stays on.
 * @param stored the modification's saved flags
 * @param baseline the baseline, when loaded
 * @param modification the modification's effective data, when loaded
 * @returns the saved flags, plus a flag for every opportunity whose fields differ from the baseline
 */
export function getEffectiveExploreOpportunityFlags(stored: ExploreOpportunityFlags | undefined, baseline: PHAST | undefined, modification: PHAST | undefined): ExploreOpportunityFlags {
  const flags: ExploreOpportunityFlags = { ...stored };
  if (!baseline || !modification) {
    return flags;
  }
  (Object.values(ExploreOpportunityCategory) as ExploreOpportunityCategory[]).forEach(category => {
    if (!flags[category]?.hasOpportunity && opportunityDiffersFromBaseline(category, baseline, modification)) {
      flags[category] = { hasOpportunity: true, display: EXPLORE_OPPORTUNITY_DISPLAY_NAMES[category] };
    }
  });
  return flags;
}
