import { computed, inject, Injectable, Signal } from '@angular/core';
import { ConvertValue } from '../../../shared/convert-units/ConvertValue';
import { finiteOr } from '../../../shared/helperFunctions';
import { EnergyUseReportData } from '../../../shared/models/phast/phast';
import { Settings } from '../../../shared/models/settings';
import { ProcessHeatingAssessmentService } from '../../services/process-heating-assessment.service';
import { ProcessHeatingResultsService } from '../../services/process-heating-results.service';
import { AuxiliaryEquipmentResultsService } from '../../services/auxiliary-equipment-results.service';

/** Typical electricity heating value, 9,800 Btu/kWh, used by legacy for the Electricity row. */
const ELECTRICITY_HEATING_VALUE_BTU_PER_KWH = 9800;

export interface EnergySourceRow {
  name: string;
  energyUsed?: number;
  energyUsedUnit?: string;
  heatingValue?: number;
  heatingValueUnit?: string;
  costPerUnit?: number;
  costUnit?: string;
}

export interface EnergyComparisonRow {
  label: string;
  unit: string;
  calculated?: number;
  metered?: number;
  designed?: number;
}

export interface EnergySummaryUI {
  sources: EnergySourceRow[];
  comparison: EnergyComparisonRow[];
  equipmentNotes?: string;
  operatingConditions?: string;
  energyPerTimeUnit: string;
}

/** Baseline-only energy sources and calculated vs metered vs designed energy comparison. */
@Injectable()
export class EnergySummaryResultsService {
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly resultsService = inject(ProcessHeatingResultsService);
  private readonly auxiliaryEquipmentResultsService = inject(AuxiliaryEquipmentResultsService);

  private readonly energyUseReportData: Signal<EnergyUseReportData | undefined> = computed(() => {
    const results = this.resultsService.scenarioResults('baseline');
    return results
      ? this.resultsService.getEnergyUseReportData(this.assessmentService.scenarioPhastSignal('baseline'), results, this.assessmentService.settingsSignal())
      : undefined;
  });

  private readonly units: Signal<{ baseEnergyUnit: string; energyPerMassUnit: string }> = computed(() => {
    const settings = this.assessmentService.settingsSignal();
    const energyUsed = this.energyUseReportData();
    return {
      baseEnergyUnit: energyUsed?.baseEnergyUnit ?? this.getBaseEnergyUnit(settings),
      energyPerMassUnit: energyUsed?.energyPerMassUnit ?? this.getEnergyPerMassUnit(settings),
    };
  });

  /**
   * Calculated vs metered vs designed rows, shared by the report and the Energy Validation results panel.
   * Metered and designed don't wait for heat balance results, since Energy Validation comes before Heat Balance.
   */
  readonly energyComparison: Signal<EnergyComparisonRow[]> = computed(() => {
    const settings = this.assessmentService.settingsSignal();
    const phast = this.assessmentService.scenarioPhastSignal('baseline');
    // EAF's report-data units are for its fuel inputs; the comparison values are in the energy result unit
    const energyUsedUnit = this.getBaseEnergyUnit(settings);
    const energyIntensityUnit = this.getEnergyPerMassUnit(settings);
    const calculated = this.resultsService.scenarioResults('baseline') ? this.resultsService.getCalculatedByPhast(phast, settings) : undefined;
    const metered = this.resultsService.getMeteredEnergyResults(phast, settings);
    const designed = this.resultsService.getDesignedEnergyResults(phast, settings);
    // Legacy metered and designed electricity are the legacy equipment sum, so every column shows the same total
    const auxiliaryEquipmentResults = this.auxiliaryEquipmentResultsService.scenarioResults('baseline');
    const auxiliaryEquipmentPower = auxiliaryEquipmentResults.isComplete ? auxiliaryEquipmentResults.totalPower : undefined;
    // Metered and Designed inputs are optional, so a partly entered source can divide by an empty input
    return [
      { label: 'Energy Used', unit: energyUsedUnit, calculated: calculated?.fuelEnergyUsed, metered: finiteOr(metered?.metered.hourlyEnergy, undefined), designed: finiteOr(designed?.designed.hourlyEnergy, undefined) },
      { label: 'Energy Intensity for Charge Materials', unit: energyIntensityUnit, calculated: calculated?.energyIntensity, metered: finiteOr(metered?.metered.energyIntensity, undefined), designed: finiteOr(designed?.designed.energyIntensity, undefined) },
      {
        label: 'Auxiliary Electricity Used',
        unit: 'kW',
        calculated: auxiliaryEquipmentPower,
        metered: metered ? auxiliaryEquipmentPower : undefined,
        designed: designed ? auxiliaryEquipmentPower : undefined,
      },
    ];
  });

  readonly energySummaryUI: Signal<EnergySummaryUI | undefined> = computed(() => {
    const settings = this.assessmentService.settingsSignal();
    const phast = this.assessmentService.scenarioPhastSignal('baseline');
    const results = this.resultsService.scenarioResults('baseline');
    const energyUsed = this.energyUseReportData();
    if (!results || !energyUsed) {
      return undefined;
    }

    const isEaf = settings.furnaceType === 'Electric Arc Furnace (EAF)';
    const { baseEnergyUnit, energyPerMassUnit } = this.units();
    const energyPerTimeUnit = `${settings.energyResultUnit}/kWh`;
    const energyCostUnit = settings.unitsOfMeasure === 'Metric' ? '/GJ' : '/MMBtu';
    const costs = phast.operatingCosts;
    const eafHourly = results.hourlyEAFResults;

    const sources: EnergySourceRow[] = [
      {
        name: energyUsed.fuelName || 'Fuel',
        energyUsed: energyUsed.fuelEnergyUsed,
        energyUsedUnit: baseEnergyUnit,
        heatingValue: energyUsed.fuelHeatingValue,
        heatingValueUnit: energyPerMassUnit,
        costPerUnit: costs.fuelCost,
        costUnit: energyCostUnit,
      },
    ];
    if (isEaf && eafHourly) {
      sources.push(
        { name: 'Coal Carbon', energyUsed: eafHourly.coalCarbonUsed, energyUsedUnit: baseEnergyUnit, heatingValue: eafHourly.coalHeatingValue, heatingValueUnit: energyPerMassUnit, costPerUnit: costs.coalCarbonCost, costUnit: energyCostUnit },
        { name: 'Electrode', energyUsed: eafHourly.electrodeEnergyUsed, energyUsedUnit: baseEnergyUnit, heatingValue: eafHourly.electrodeHeatingValue, heatingValueUnit: energyPerMassUnit, costPerUnit: costs.electrodeCost, costUnit: energyCostUnit },
        { name: 'Other Fuels', energyUsed: eafHourly.otherFuelUsed, energyUsedUnit: baseEnergyUnit, costPerUnit: costs.otherFuelCost, costUnit: energyCostUnit },
      );
    }
    if (settings.energySourceType === 'Electricity') {
      sources.push({
        name: 'Electricity',
        energyUsed: energyUsed.electricEnergyUsed,
        energyUsedUnit: 'kW',
        heatingValue: new ConvertValue(ELECTRICITY_HEATING_VALUE_BTU_PER_KWH, 'Btu', settings.energyResultUnit).convertedValue,
        heatingValueUnit: energyPerTimeUnit,
        costPerUnit: costs.electricityCost,
        costUnit: '/kWh',
      });
    }
    const steamHeatingValue = phast.meteredEnergy?.meteredEnergySteam?.totalHeatSteam;
    sources.push({
      name: 'Steam',
      energyUsed: energyUsed.steamEnergyUsed,
      energyUsedUnit: baseEnergyUnit,
      heatingValue: steamHeatingValue,
      heatingValueUnit: energyPerMassUnit,
      costPerUnit: costs.steamCost,
      costUnit: energyCostUnit,
    });

    return {
      sources,
      comparison: this.energyComparison(),
      equipmentNotes: phast.equipmentNotes,
      operatingConditions: phast.operatingHours?.operatingConditions,
      energyPerTimeUnit,
    };
  });

  private getBaseEnergyUnit(settings: Settings): string {
    return settings.energyResultUnit !== 'kWh' && settings.energySourceType !== 'Electricity'
      ? `${settings.energyResultUnit}/hr`
      : settings.energyResultUnit;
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
}
