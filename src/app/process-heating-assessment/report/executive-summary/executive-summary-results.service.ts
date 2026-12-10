import { computed, inject, Injectable, Signal } from '@angular/core';
import { isEqual } from 'lodash';
import { ConvertValue } from '../../../shared/convert-units/ConvertValue';
import { FeatureFlagService } from '../../../shared/feature-flag.service';
import { finiteOr } from '../../../shared/helperFunctions';
import { ExecutiveSummary, PhastCo2EmissionsOutput } from '../../../shared/models/phast/phast';
import { ModificationNameCell, ReportColumnCell, ReportTableRow } from '../../../shared/report-builder/models/report-ui-models';
import { Settings } from '../../../shared/models/settings';
import { getModificationName, ProcessHeatingModification } from '../../models/modification';
import { EAFResults, Losses, Notes, PHAST, PhastResults } from '../../models/phast';
import { FUEL_SWITCHING_VIEW_LINK, TabbedLossKey } from '../../models/views';
import { ModificationService } from '../../services/modification.service';
import { ProcessHeatingAssessmentService } from '../../services/process-heating-assessment.service';
import { AssessmentScenario } from '../../services/scenario-settings.util';
import { ProcessHeatingResultsService } from '../../services/process-heating-results.service';
import { AuxiliaryEquipmentResultsService } from '../../services/auxiliary-equipment-results.service';
import { getElectricalEnergyUsed } from '../../../phast/electrical-energy-used.util';
import { ChargeMaterial } from '../../../shared/models/phast/losses/chargeMaterial';
import { getEffectiveExploreOpportunityFlags } from '../../explore-opportunities/opportunity-differences.util';
import { EnergySourceMarkedRow, getEnergySourceMarker, hasSwitchedEnergySource } from '../../models/energy-source';

export interface ExecutiveSummaryUI {
  modificationNames: ModificationNameCell[];
  summaryRows: ReportTableRow[];
  eafEnergyRows: EnergySourceMarkedRow[];
  co2Rows: EnergySourceMarkedRow[];
  costRows: EnergySourceMarkedRow[];
  notes: SummaryNote[];
}

export interface ScenarioSavings {
  costSavings: number;
  energySavings: number;
}

export interface SummaryNote {
  modificationId: string;
  modificationName: string;
  lossName: string;
  note: string;
}

interface ScenarioSummary {
  name: string;
  /** The scenario's own settings; its energy source can differ from the baseline's */
  settings: Settings;
  summary: ExecutiveSummary;
  results: PhastResults;
  /** Auxiliary equipment energy in `settings.energyResultUnit`/yr; not part of `summary.annualEnergyUsed`, but included in savings and cost */
  auxAnnualEnergyUsed: number;
  /** $/yr at the facility electricity cost, included in `summary.annualCost` */
  auxAnnualCost: number;
}

/** In the order the report lists changed loss types. Legacy auxiliary power losses aren't reported, so every other loss type needs a label. */
const LOSS_LABELS: Record<TabbedLossKey, string> = {
  atmosphereLosses: 'Atmosphere',
  chargeMaterials: 'Charge Materials',
  coolingLosses: 'Cooling',
  energyInputEAF: 'Energy Input',
  energyInputExhaustGasLoss: 'Exhaust Gas Energy Input',
  exhaustGasEAF: 'Exhaust Gas',
  extendedSurfaces: 'Extended Surface',
  fixtureLosses: 'Fixture',
  flueGasLosses: 'Flue Gas',
  leakageLosses: 'Leakage',
  openingLosses: 'Opening',
  otherLosses: 'Other',
  slagLosses: 'Slag',
  wallLosses: 'Wall',
};

const PERCENT = '%';

/**
 * Charge material `heatLoss` is a saved result, not an input, and materials saved before it was added lack it, so a
 * scenario edited since then would otherwise always differ from one that wasn't.
 */
function withoutCalculatedHeatLoss(materials: ChargeMaterial[] | undefined): ChargeMaterial[] | undefined {
  return materials?.map(material => ({ ...material, heatLoss: undefined }));
}

function lossListChanged(baseline: Losses | undefined, modification: Losses | undefined, key: keyof Losses): boolean {
  if (key === 'chargeMaterials') {
    return !isEqual(withoutCalculatedHeatLoss(baseline?.chargeMaterials), withoutCalculatedHeatLoss(modification?.chargeMaterials));
  }
  return !isEqual(baseline?.[key], modification?.[key]);
}

type ScenarioFilter = (scenario: ScenarioSummary) => boolean;

function isEaf(settings: Settings): boolean {
  return settings.furnaceType === 'Electric Arc Furnace (EAF)';
}

const isEafScenario: ScenarioFilter = scenario => isEaf(scenario.settings);
const isElectricScenario: ScenarioFilter = scenario => scenario.settings.energySourceType === 'Electricity';

/** Leaves the value out (placeholder cell) for scenarios whose energy source doesn't produce it. */
function valueIfApplies(appliesTo: ScenarioFilter, getValue: (scenario: ScenarioSummary) => number | undefined): (scenario: ScenarioSummary) => number | undefined {
  return scenario => appliesTo(scenario) ? getValue(scenario) : undefined;
}

const NOTE_LABELS: Array<{ key: keyof Notes; label: string }> = [
  { key: 'atmosphereNotes', label: 'Atmosphere Losses' },
  { key: 'auxiliaryEquipmentNotes', label: 'Auxiliary Equipment' },
  { key: 'chargeNotes', label: 'Charge Materials' },
  { key: 'coolingNotes', label: 'Cooling Losses' },
  { key: 'energyInputNotes', label: 'Energy Input' },
  { key: 'energyInputExhaustGasNotes', label: 'Energy Input Exhaust Gas' },
  { key: 'exhaustGasNotes', label: 'Exhaust Gas Losses' },
  { key: 'extendedNotes', label: 'Extended Surface Losses' },
  { key: 'fixtureNotes', label: 'Fixture Losses' },
  { key: 'flueGasNotes', label: 'Flue Gas Losses' },
  { key: 'heatSystemEfficiencyNotes', label: 'Heat System Efficiency' },
  { key: 'leakageNotes', label: 'Leakage Losses' },
  { key: 'openingNotes', label: 'Opening Losses' },
  { key: 'operationsNotes', label: 'Operations' },
  { key: 'otherNotes', label: 'Other Losses' },
  { key: 'slagNotes', label: 'Slag Losses' },
  { key: 'wallNotes', label: 'Wall Losses' },
];

/**
 * Builds the Executive Summary report tables for baseline and every modification from live
 * scenario results. All values are computed here so the component only renders rows.
 */
@Injectable()
export class ExecutiveSummaryResultsService {
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly resultsService = inject(ProcessHeatingResultsService);
  private readonly modificationService = inject(ModificationService);
  private readonly featureFlagService = inject(FeatureFlagService);
  private readonly auxiliaryEquipmentResultsService = inject(AuxiliaryEquipmentResultsService);

  private readonly scenarioSummaries = computed(() => {
    const settings = this.assessmentService.settingsSignal();
    const baselinePhast = this.assessmentService.readScenarioPhast('baseline');
    const modifications = this.modificationService.modifications();
    // A partial aux total would read as savings, so aux is left out of every column when any scenario is missing inputs
    const includeAux = ['baseline', ...modifications.map(modification => modification.id)]
      .filter(scenario => this.resultsService.scenarioResults(scenario))
      .every(scenario => this.auxiliaryEquipmentResultsService.scenarioResults(scenario).isComplete);
    const baseline = this.getScenarioSummary('baseline', includeAux);
    if (!baseline) {
      return undefined;
    }

    const modificationSummaries: ScenarioSummary[] = modifications.map(modification =>
      this.getScenarioSummary(modification.id, includeAux, baseline)
    );
    this.applyCo2Savings(baseline, modificationSummaries.filter(Boolean));
    return { settings, baselinePhast, baseline, modifications, modificationSummaries };
  });

  /** Annual energy and cost savings against baseline, keyed by scenario id ('baseline' is always zero) */
  readonly scenarioSavings: Signal<Record<string, ScenarioSavings>> = computed(() => {
    const summaries = this.scenarioSummaries();
    if (!summaries) {
      return {};
    }
    const savings: Record<string, ScenarioSavings> = { baseline: { costSavings: 0, energySavings: 0 } };
    summaries.modifications.forEach((modification, index) => {
      const summary = summaries.modificationSummaries[index]?.summary;
      if (summary) {
        savings[modification.id] = { costSavings: summary.annualCostSavings, energySavings: summary.annualEnergySavings };
      }
    });
    return savings;
  });

  readonly executiveSummaryUI: Signal<ExecutiveSummaryUI | undefined> = computed(() => {
    const summaries = this.scenarioSummaries();
    if (!summaries) {
      return undefined;
    }
    const { settings, baselinePhast, baseline, modifications, modificationSummaries } = summaries;

    const showCo2 = this.featureFlagService.showOperationalImpacts();
    const validModifications = modifications.filter((_, index) => modificationSummaries[index]);
    const mods = modificationSummaries.filter(Boolean);
    const scenarios = [baseline, ...mods];

    return {
      modificationNames: validModifications.map(modification => ({ id: modification.id, name: getModificationName(modification) })),
      summaryRows: this.buildSummaryRows(baseline, mods, settings, showCo2, validModifications, baselinePhast),
      eafEnergyRows: scenarios.some(isEafScenario) ? this.buildEafEnergyRows(baseline, mods, settings) : [],
      co2Rows: showCo2 && scenarios.some(isElectricScenario) ? this.buildCo2Rows(baseline, mods, settings) : [],
      costRows: scenarios.some(isElectricScenario) ? this.buildCostRows(baseline, mods, settings) : [],
      notes: this.buildNotes(validModifications),
    };
  });

  /**
   * Auxiliary equipment is calculated apart from the heat balance, then added to the scenario's energy intensity,
   * savings, and cost.
   * @param includeAux false leaves aux energy and cost at 0
   */
  private getScenarioSummary(scenario: AssessmentScenario, includeAux: boolean, baseline?: ScenarioSummary): ScenarioSummary | undefined {
    const settings = this.assessmentService.scenarioSettings(scenario);
    const phast = this.assessmentService.readScenarioPhast(scenario);
    const results = this.resultsService.scenarioResults(scenario);
    if (!results) {
      return undefined;
    }
    const auxiliaryEquipment = this.auxiliaryEquipmentResultsService.scenarioResults(scenario);
    const auxAnnualEnergyUsed = includeAux ? new ConvertValue(auxiliaryEquipment.totalEnergyUse, 'kWh', settings.energyResultUnit).convertedValue : 0;
    const auxAnnualCost = includeAux ? auxiliaryEquipment.totalEnergyCost : 0;
    // kW running for one hour, in the same per-hour basis as gross heat input
    const auxHourlyEnergyUsed = includeAux ? new ConvertValue(auxiliaryEquipment.totalPower, 'kWh', settings.energyResultUnit).convertedValue : 0;
    const annualEnergyUsed = results.grossHeatInput * phast.operatingHours.hoursPerYear;
    const summary: ExecutiveSummary = {
      percentSavings: 0,
      annualEnergyUsed,
      energyPerMass: this.calcEnergyPerMass(phast, settings, results.grossHeatInput + auxHourlyEnergyUsed),
      annualEnergySavings: 0,
      annualCost: 0,
      annualCostSavings: 0,
      implementationCosts: 0,
      paybackPeriod: 0,
      co2EmissionsOutput: results.co2EmissionsOutput,
    };
    this.calcAnnualCosts(summary, results, settings, phast);
    summary.annualCost += auxAnnualCost;

    if (baseline) {
      summary.annualCostSavings = baseline.summary.annualCost - summary.annualCost;
      summary.annualEnergySavings = (baseline.summary.annualEnergyUsed + baseline.auxAnnualEnergyUsed) - (summary.annualEnergyUsed + auxAnnualEnergyUsed);
      summary.percentSavings = Math.round((summary.annualCostSavings * 100) / baseline.summary.annualCost) || 0;
      summary.implementationCosts = phast.implementationCost;
      summary.paybackPeriod = summary.annualCostSavings > 0 && phast.implementationCost
        ? (phast.implementationCost / summary.annualCostSavings) * 12
        : 0;
    }
    const modification = this.modificationService.modifications().find(candidate => candidate.id === scenario);
    const name = modification ? getModificationName(modification) : 'Baseline';
    return { name, settings, summary, results, auxAnnualEnergyUsed, auxAnnualCost };
  }

  /** @returns hourly energy per unit of charge feed rate, in Btu/lb or kJ/kg when the result unit is MMBtu or GJ */
  private calcEnergyPerMass(phast: PHAST, settings: Settings, hourlyEnergyUsed: number): number {
    const feedRate = (phast.losses?.chargeMaterials ?? []).reduce((sum, material) => {
      switch (material.chargeMaterialType) {
        case 'Gas': return sum + material.gasChargeMaterial.feedRate;
        case 'Solid': return sum + material.solidChargeMaterial.chargeFeedRate;
        case 'Liquid': return sum + material.liquidChargeMaterial.chargeFeedRate;
        default: return sum;
      }
    }, 0);
    const energyPerMass = (hourlyEnergyUsed / feedRate) || 0;
    if (settings.energyResultUnit === 'MMBtu') {
      return new ConvertValue(energyPerMass, 'MMBtu', 'Btu').convertedValue;
    }
    if (settings.energyResultUnit === 'GJ') {
      return new ConvertValue(energyPerMass, 'GJ', 'kJ').convertedValue;
    }
    return energyPerMass;
  }

  private calcAnnualCosts(summary: ExecutiveSummary, results: PhastResults, settings: Settings, phast: PHAST): void {
    const { operatingCosts, operatingHours } = phast;
    if (settings.energySourceType === 'Electricity') {
      if (isEaf(settings)) {
        const energyInput = phast.losses.energyInputEAF?.[0];
        summary.annualNaturalGasCost = results.annualEAFResults.naturalGasUsed * operatingCosts.fuelCost;
        summary.annualCarbonCoalCost = energyInput ? energyInput.coalCarbonInjection * operatingCosts.coalCarbonCost * operatingHours.hoursPerYear : 0;
        summary.annualElectrodeCost = energyInput ? energyInput.electrodeUse * operatingCosts.electrodeCost * operatingHours.hoursPerYear : 0;
        summary.annualOtherFuelCost = results.annualEAFResults.otherFuelUsed * operatingCosts.otherFuelCost;
        summary.annualElectricityCost = results.annualEAFResults.electricEnergyUsed * operatingCosts.electricityCost;
        summary.annualTotalFuelCost = summary.annualNaturalGasCost + summary.annualCarbonCoalCost + summary.annualElectrodeCost + summary.annualOtherFuelCost;
      } else {
        const totalHeatInput = (phast.losses.energyInputExhaustGasLoss ?? []).reduce((sum, loss) => sum + loss.totalHeatInput, 0);
        const electricalEnergyUsedKwh = new ConvertValue(getElectricalEnergyUsed(results, settings), settings.energyResultUnit, 'kWh').convertedValue;
        summary.annualElectricityCost = electricalEnergyUsedKwh * operatingHours.hoursPerYear * operatingCosts.electricityCost;
        summary.annualTotalFuelCost = totalHeatInput * operatingHours.hoursPerYear * operatingCosts.fuelCost;
      }
      summary.annualCost = summary.annualTotalFuelCost + summary.annualElectricityCost;
      return;
    }

    const billedEnergyUnit = settings.unitsOfMeasure === 'Metric' ? 'GJ' : 'MMBtu';
    const annualBilledEnergy = new ConvertValue(summary.annualEnergyUsed, settings.energyResultUnit, billedEnergyUnit).convertedValue;
    if (settings.energySourceType === 'Fuel') {
      summary.annualCost = annualBilledEnergy * operatingCosts.fuelCost;
    } else if (settings.energySourceType === 'Steam') {
      summary.annualCost = annualBilledEnergy * operatingCosts.steamCost;
    }
  }

  private applyCo2Savings(baseline: ScenarioSummary, modifications: ScenarioSummary[]): void {
    modifications.forEach(({ summary, results }) => {
      if (summary.co2EmissionsOutput && baseline.summary.co2EmissionsOutput) {
        summary.co2EmissionsOutput = {
          ...summary.co2EmissionsOutput,
          emissionsSavings: this.resultsService.getCo2EmissionsSavings(baseline.results, results, 'totalEmissionOutput'),
        };
      }
    });
  }

  private buildSummaryRows(
    baseline: ScenarioSummary,
    mods: ScenarioSummary[],
    settings: Settings,
    showCo2: boolean,
    modifications: ProcessHeatingModification[],
    baselinePhast: PHAST
  ): ReportTableRow[] {
    const energyPerMassUnit = this.getEnergyPerMassUnit(settings);
    const annualEnergyUnit = `${settings.energyResultUnit}/yr`;
    const emissionsUnit = `${settings.emissionsUnit === 'Metric' ? 'tonne' : 'ton'} CO<sub>2</sub>`;
    const rows: ReportTableRow[] = [
      { ...this.row('Percent Savings', PERCENT, baseline, mods, s => s.percentSavings, 'whole', false), display: 'percent-graph' },
      this.row('Energy Intensity', energyPerMassUnit, baseline, mods, s => s.energyPerMass, 'sig5'),
    ];
    if (showCo2) {
      rows.push(
        this.row('Total CO<sub>2</sub> Emissions', emissionsUnit, baseline, mods, s => s.co2EmissionsOutput?.totalEmissionOutput, 'decimal2'),
        this.row('CO<sub>2</sub> Emissions Savings', emissionsUnit, baseline, mods, s => s.co2EmissionsOutput?.emissionsSavings, 'decimal2', false),
      );
    }
    rows.push(this.row('Energy Used', annualEnergyUnit, baseline, mods, s => s.annualEnergyUsed, 'sig5'));
    if (this.hasAuxiliaryEquipment(baseline, mods)) {
      rows.push(this.scenarioRow('Aux. Energy Used', annualEnergyUnit, baseline, mods, s => s.auxAnnualEnergyUsed, 'sig5'));
    }
    rows.push(
      { ...this.row('Energy Savings', annualEnergyUnit, baseline, mods, s => s.annualEnergySavings, 'sig5', false), className: 'emphasis' },
      this.row('Cost', settings.currency, baseline, mods, s => s.annualCost, 'whole'),
      { ...this.row('Cost Savings', settings.currency, baseline, mods, s => s.annualCostSavings, 'whole', false), className: 'emphasis' },
      this.row('Implementation Costs', settings.currency, baseline, mods, s => s.implementationCosts, 'whole', false),
      { ...this.row('Simple Payback Period', 'months', baseline, mods, s => s.paybackPeriod, 'sig5', false), className: 'emphasis' },
      this.listRow('Selected Energy Projects', modifications.map(modification => {
        const flags = getEffectiveExploreOpportunityFlags(modification.exploreOpportunityFlags, baselinePhast, this.assessmentService.readScenarioPhast(modification.id));
        return Object.values(flags).filter(flag => flag?.hasOpportunity).map(flag => flag.display);
      })),
      this.listRow('Modifications', modifications.map(modification => this.getModificationsMade(baselinePhast, modification.id))),
    );
    return rows;
  }

  private buildEafEnergyRows(baseline: ScenarioSummary, mods: ScenarioSummary[], settings: Settings): EnergySourceMarkedRow[] {
    // EAF fuel inputs are entered in MMBtu or GJ regardless of the kWh energy result unit
    const fuelUnit = settings.unitsOfMeasure === 'Metric' ? 'GJ/yr' : 'MMBtu/yr';
    const eaf = (field: keyof EAFResults) => (scenario: ScenarioSummary) => scenario.results.annualEAFResults?.[field];
    return [
      this.energySourceRow('Electrical', 'kWh/yr', baseline, mods, isEafScenario, eaf('electricEnergyUsed'), 'whole'),
      this.energySourceRow('Natural Gas', fuelUnit, baseline, mods, isEafScenario, eaf('naturalGasUsed'), 'whole'),
      this.energySourceRow('Coal Carbon', fuelUnit, baseline, mods, isEafScenario, eaf('coalCarbonUsed'), 'whole'),
      this.energySourceRow('Electrode', fuelUnit, baseline, mods, isEafScenario, eaf('electrodeEnergyUsed'), 'whole'),
      this.energySourceRow('Other Fuel', fuelUnit, baseline, mods, isEafScenario, eaf('otherFuelUsed'), 'whole'),
    ];
  }

  private buildCo2Rows(baseline: ScenarioSummary, mods: ScenarioSummary[], settings: Settings): EnergySourceMarkedRow[] {
    const unit = `${settings.emissionsUnit === 'Metric' ? 'tonne' : 'ton'} CO<sub>2</sub>`;
    const scenarios = [baseline, ...mods];
    const co2 = (field: keyof PhastCo2EmissionsOutput) => (scenario: ScenarioSummary) => scenario.results.co2EmissionsOutput?.[field];
    // EAF's fuel emissions are natural gas only; standard electric furnaces report all fuel
    const fuelLabel = scenarios.filter(isElectricScenario).every(isEafScenario) ? 'Natural Gas CO<sub>2</sub> Emissions' : 'Fuel CO<sub>2</sub> Emissions';
    const rows = [
      this.energySourceRow('Electrical CO<sub>2</sub> Emissions', unit, baseline, mods, isElectricScenario, co2('electricityEmissionOutput'), 'decimal2'),
      this.energySourceRow(fuelLabel, unit, baseline, mods, isElectricScenario, co2('fuelEmissionOutput'), 'decimal2'),
    ];
    if (scenarios.some(isEafScenario)) {
      rows.push(
        this.energySourceRow('Coal Carbon CO<sub>2</sub> Emissions', unit, baseline, mods, isEafScenario, co2('coalCarbonEmissionsOutput'), 'decimal2'),
        this.energySourceRow('Electrode CO<sub>2</sub> Emissions', unit, baseline, mods, isEafScenario, co2('electrodeEmissionsOutput'), 'decimal2'),
        this.energySourceRow('Other Fuel CO<sub>2</sub> Emissions', unit, baseline, mods, isEafScenario, co2('otherFuelEmissionsOutput'), 'decimal2'),
      );
    }
    return rows;
  }

  private buildCostRows(baseline: ScenarioSummary, mods: ScenarioSummary[], settings: Settings): EnergySourceMarkedRow[] {
    const unit = settings.currency;
    const scenarios = [baseline, ...mods];
    const cost = (getCost: (summary: ExecutiveSummary) => number | undefined) => (scenario: ScenarioSummary) => getCost(scenario.summary);
    const isStandardElectricScenario: ScenarioFilter = scenario => isElectricScenario(scenario) && !isEafScenario(scenario);
    const rows: EnergySourceMarkedRow[] = [
      this.energySourceRow('Electrical', unit, baseline, mods, isElectricScenario, cost(s => s.annualElectricityCost), 'whole'),
    ];
    if (scenarios.some(isEafScenario)) {
      rows.push(
        this.energySourceRow('Natural Gas', unit, baseline, mods, isEafScenario, cost(s => s.annualNaturalGasCost), 'whole'),
        this.energySourceRow('Coal Carbon', unit, baseline, mods, isEafScenario, cost(s => s.annualCarbonCoalCost), 'whole'),
        this.energySourceRow('Electrode', unit, baseline, mods, isEafScenario, cost(s => s.annualElectrodeCost), 'whole'),
        this.energySourceRow('Other Fuel', unit, baseline, mods, isEafScenario, cost(s => s.annualOtherFuelCost), 'whole'),
      );
    }
    if (scenarios.some(isStandardElectricScenario)) {
      rows.push(this.energySourceRow('Fuel', unit, baseline, mods, isStandardElectricScenario, cost(s => s.annualTotalFuelCost), 'whole'));
    }
    if (this.hasAuxiliaryEquipment(baseline, mods)) {
      rows.push(this.scenarioRow('Auxiliary Equipment', unit, baseline, mods, scenario => scenario.auxAnnualCost, 'whole'));
    }
    return rows;
  }

  private hasAuxiliaryEquipment(baseline: ScenarioSummary, mods: ScenarioSummary[]): boolean {
    return [baseline, ...mods].some(scenario => scenario.auxAnnualEnergyUsed > 0);
  }

  /** A baseline-less row whose modification cells list one item per line. */
  private listRow(label: string, itemsByModification: string[][]): ReportTableRow {
    return {
      label,
      className: 'default',
      display: 'list',
      baseline: { value: null },
      modifications: itemsByModification.map(items => ({ value: items.length ? items.join('\n') : null })),
    };
  }

  private row(
    label: string,
    units: string,
    baseline: ScenarioSummary,
    mods: ScenarioSummary[],
    getValue: (summary: ExecutiveSummary) => number | undefined,
    format: CellFormat,
    showBaseline: boolean = true
  ): ReportTableRow {
    return this.scenarioRow(label, units, baseline, mods, scenario => getValue(scenario.summary), format, showBaseline);
  }

  /** A row only the scenarios `appliesTo` matches fill in; it is marked with their energy sources when other scenarios leave it empty. */
  private energySourceRow(
    label: string,
    units: string,
    baseline: ScenarioSummary,
    mods: ScenarioSummary[],
    appliesTo: ScenarioFilter,
    getValue: (scenario: ScenarioSummary) => number | undefined,
    format: CellFormat,
  ): EnergySourceMarkedRow {
    const scenarios = [baseline, ...mods];
    const users = scenarios.filter(appliesTo).map(({ name, settings }) => ({ name, settings }));
    return {
      ...this.scenarioRow(label, units, baseline, mods, valueIfApplies(appliesTo, getValue), format),
      marker: getEnergySourceMarker(users, scenarios.length),
    };
  }

  private scenarioRow(
    label: string,
    units: string,
    baseline: ScenarioSummary,
    mods: ScenarioSummary[],
    getValue: (scenario: ScenarioSummary) => number | undefined,
    format: CellFormat,
    showBaseline: boolean = true
  ): ReportTableRow {
    return {
      label,
      units: units || undefined,
      className: 'default',
      baseline: showBaseline ? this.cell(getValue(baseline), format) : { value: null },
      modifications: mods.map(scenario => this.cell(getValue(scenario), format)),
    };
  }

  /** Zero and missing values render as the empty placeholder, matching legacy. */
  private cell(value: number | undefined, format: CellFormat): ReportColumnCell {
    const finite = finiteOr(value, 0);
    if (!finite) {
      return { value: null };
    }
    switch (format) {
      case 'sig5': return { value: Number(finite.toPrecision(5)), decimalPipe: '1.0-5' };
      case 'decimal2': return { value: finite, decimalPipe: '1.0-2' };
      default: return { value: finite, decimalPipe: '1.0-0' };
    }
  }

  private getEnergyPerMassUnit(settings: Settings): string {
    if (settings.energyResultUnit === 'MMBtu') {
      return 'Btu/lb';
    }
    if (settings.energyResultUnit === 'GJ') {
      return 'kJ/kg';
    }
    return `${settings.energyResultUnit}/${settings.unitsOfMeasure === 'Metric' ? 'kg' : 'lb'}`;
  }

  private getModificationsMade(baseline: PHAST, modificationId: string): string[] {
    const modification = this.assessmentService.readScenarioPhast(modificationId);
    const changes = (Object.keys(LOSS_LABELS) as TabbedLossKey[])
      .filter(key => lossListChanged(baseline.losses, modification.losses, key))
      .map(key => LOSS_LABELS[key]);
    if (!isEqual(baseline.operatingHours, modification.operatingHours) || !isEqual(baseline.operatingCosts, modification.operatingCosts)) {
      changes.push('Operations');
    }
    if (baseline.systemEfficiency !== modification.systemEfficiency) {
      changes.push('Heat System Efficiency');
    }
    if (!isEqual(baseline.auxiliaryEquipment ?? [], modification.auxiliaryEquipment ?? [])) {
      changes.push('Auxiliary Equipment');
    }
    if (hasSwitchedEnergySource(this.assessmentService.scenarioSettings('baseline'), this.assessmentService.scenarioSettings(modificationId))) {
      changes.unshift(FUEL_SWITCHING_VIEW_LINK.label);
    }
    return changes;
  }

  private buildNotes(modifications: ProcessHeatingModification[]): SummaryNote[] {
    return modifications.flatMap(modification =>
      NOTE_LABELS
        .filter(({ key }) => modification.notes?.[key])
        .map(({ key, label }) => ({
          modificationId: modification.id,
          modificationName: getModificationName(modification),
          lossName: label,
          note: modification.notes[key],
        }))
    );
  }
}

type CellFormat = 'sig5' | 'decimal2' | 'whole';
