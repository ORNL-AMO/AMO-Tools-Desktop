import { Losses, Notes } from './phast';

export const MainView = {
  BASELINE: 'baseline',
  ASSESSMENT: 'assessment',
  DIAGRAM: 'diagram',
  REPORT: 'report',
  SANKEY: 'sankey',
  CALCULATORS: 'calculators',
} as const;
export type MainView = typeof MainView[keyof typeof MainView];

/** Auxiliary Equipment's view in every context it appears: its Baseline step and its Expert View tab. */
export const AUXILIARY_EQUIPMENT_VIEW = 'auxiliary-equipment';

/** Expert View tab where a modification picks its own energy source; not a route. */
export const FUEL_SWITCHING_VIEW = 'fuel-switching';

export const BaselineView = {
  ASSESSMENT_SETTINGS: 'assessment-settings',
  ENERGY_VALIDATION: 'energy-validation',
  HEAT_BALANCE: 'heat-balance',
  AUXILIARY_EQUIPMENT: AUXILIARY_EQUIPMENT_VIEW,
} as const;
export type BaselineView = typeof BaselineView[keyof typeof BaselineView];

export const EnergyValidationView = {
  DESIGNED_ENERGY: 'designed-energy',
  METERED_ENERGY: 'metered-energy',
} as const;
export type EnergyValidationView = typeof EnergyValidationView[keyof typeof EnergyValidationView];

export const AssessmentView = {
  EXPLORE_OPPORTUNITIES: 'explore-opportunities',
  EXPERT_VIEW: 'expert-view',
} as const;
export type AssessmentView = typeof AssessmentView[keyof typeof AssessmentView];

export const ReportView = {
  ENERGY_SUMMARY: 'energy-summary',
  RESULTS_DATA: 'results-data',
  REPORT_GRAPHS: 'report-graphs',
  REPORT_SANKEY: 'report-sankey',
  EXECUTIVE_SUMMARY: 'executive-summary',
  INPUT_SUMMARY: 'input-summary',
  FACILITY_INFO: 'facility-info',
} as const;
export type ReportView = typeof ReportView[keyof typeof ReportView];

export const CalculatorsView = {
  O2_ENRICHMENT: 'o2-enrichment',
  FUEL_ELECTRICITY_EQUIVALENCY: 'fuel-electricity-equivalency',
  ORIFICE_METER: 'orifice-meter',
  UNIT_CONVERTER: 'unit-converter',
} as const;
export type CalculatorsView = typeof CalculatorsView[keyof typeof CalculatorsView];

export const LossView = {
  OPERATIONS: 'operations',
  CHARGE_MATERIAL: 'charge-material',
  WALL_LOSSES: 'wall-losses',
  EXTENDED_SURFACE: 'extended-surface',
  ATMOSPHERE: 'atmosphere',
  FIXTURE: 'fixture',
  COOLING: 'cooling',
  OPENING: 'opening',
  OTHER: 'other',
  FLUE_GAS: 'flue-gas',
  GAS_LEAKAGE: 'gas-leakage',
  ENERGY_INPUT_EXHAUST_GAS: 'energy-input-exhaust-gas',
  ENERGY_INPUT: 'energy-input',
  EXHAUST_GAS: 'exhaust-gas',
  SLAG: 'slag',
  HEAT_SYSTEM_EFFICIENCY: 'heat-system-efficiency',
} as const;
export type LossView = typeof LossView[keyof typeof LossView];

export type ProcessHeatingView = MainView | BaselineView | EnergyValidationView | AssessmentView | ReportView | CalculatorsView | LossView | typeof FUEL_SWITCHING_VIEW;

/** Notes field edited from the results panel while each tab is selected in Expert View. */
export const LOSS_VIEW_NOTES_KEY: Partial<Record<ProcessHeatingView, keyof Notes>> = {
  [AUXILIARY_EQUIPMENT_VIEW]: 'auxiliaryEquipmentNotes',
  [LossView.OPERATIONS]: 'operationsNotes',
  [LossView.CHARGE_MATERIAL]: 'chargeNotes',
  [LossView.WALL_LOSSES]: 'wallNotes',
  [LossView.EXTENDED_SURFACE]: 'extendedNotes',
  [LossView.ATMOSPHERE]: 'atmosphereNotes',
  [LossView.FIXTURE]: 'fixtureNotes',
  [LossView.COOLING]: 'coolingNotes',
  [LossView.OPENING]: 'openingNotes',
  [LossView.OTHER]: 'otherNotes',
  [LossView.FLUE_GAS]: 'flueGasNotes',
  [LossView.GAS_LEAKAGE]: 'leakageNotes',
  [LossView.ENERGY_INPUT_EXHAUST_GAS]: 'energyInputExhaustGasNotes',
  [LossView.ENERGY_INPUT]: 'energyInputNotes',
  [LossView.EXHAUST_GAS]: 'exhaustGasNotes',
  [LossView.SLAG]: 'slagNotes',
  [LossView.HEAT_SYSTEM_EFFICIENCY]: 'heatSystemEfficiencyNotes',
};

/** Losses entry list edited on each loss tab. */
export const LOSS_VIEW_KEYS: Partial<Record<string, keyof Losses>> = {
  [LossView.CHARGE_MATERIAL]: 'chargeMaterials',
  [LossView.FLUE_GAS]: 'flueGasLosses',
  [LossView.WALL_LOSSES]: 'wallLosses',
  [LossView.EXTENDED_SURFACE]: 'extendedSurfaces',
  [LossView.ATMOSPHERE]: 'atmosphereLosses',
  [LossView.FIXTURE]: 'fixtureLosses',
  [LossView.COOLING]: 'coolingLosses',
  [LossView.OPENING]: 'openingLosses',
  [LossView.OTHER]: 'otherLosses',
  [LossView.GAS_LEAKAGE]: 'leakageLosses',
  [LossView.ENERGY_INPUT_EXHAUST_GAS]: 'energyInputExhaustGasLoss',
  [LossView.ENERGY_INPUT]: 'energyInputEAF',
  [LossView.EXHAUST_GAS]: 'exhaustGasEAF',
  [LossView.SLAG]: 'slagLosses',
};

/**
 * @param lossKey loss type
 * @returns the loss tab that edits the loss type's entries
 */
export function lossViewFor(lossKey: keyof Losses): LossView | undefined {
  return (Object.keys(LOSS_VIEW_KEYS) as LossView[]).find(view => LOSS_VIEW_KEYS[view] === lossKey);
}

export const HeatingEquipmentConfiguration = {
  FUEL_FIRED: 'fuel-fired',
  ELECTROTECHNOLOGY_STANDARD: 'electrotechnology-standard',
  ELECTROTECHNOLOGY_EAF: 'electrotechnology-eaf',
  CUSTOM_ELECTROTECHNOLOGY: 'custom-electrotechnology',
  STEAM: 'steam',
} as const;
export type HeatingEquipmentConfiguration = typeof HeatingEquipmentConfiguration[keyof typeof HeatingEquipmentConfiguration];

export interface HeatingSystemEnergyType {
  isFuelBased: boolean;
  isSteam: boolean;
  isElectro: boolean;
  isEAF: boolean;
}

export interface ViewLink {
  view: ProcessHeatingView;
  label: string;
  meta?: { disabled?: boolean };
}

export const MAIN_VIEW_LINKS: ViewLink[] = [
  { view: MainView.BASELINE, label: 'Baseline' },
  { view: MainView.ASSESSMENT, label: 'Assessment' },
  { view: MainView.DIAGRAM, label: 'Diagram' },
  { view: MainView.REPORT, label: 'Report' },
  { view: MainView.SANKEY, label: 'Sankey' },
  { view: MainView.CALCULATORS, label: 'Calculators' },
];

/** Baseline step, also the last Expert View tab; kept out of the heat balance tabs since it isn't part of the heat balance. */
export const AUXILIARY_EQUIPMENT_VIEW_LINK: ViewLink = { view: AUXILIARY_EQUIPMENT_VIEW, label: 'Auxiliary Equipment' };

export const FUEL_SWITCHING_VIEW_LINK: ViewLink = { view: FUEL_SWITCHING_VIEW, label: 'Fuel Switching' };

export const BASELINE_VIEW_LINKS: ViewLink[] = [
  { view: BaselineView.ASSESSMENT_SETTINGS, label: 'Assessment Settings' },
  { view: BaselineView.ENERGY_VALIDATION, label: 'Energy Validation' },
  { view: BaselineView.HEAT_BALANCE, label: 'Heat Balance' },
  AUXILIARY_EQUIPMENT_VIEW_LINK,
];

export const ENERGY_VALIDATION_VIEW_LINKS: ViewLink[] = [
  { view: EnergyValidationView.DESIGNED_ENERGY, label: 'Designed Energy' },
  { view: EnergyValidationView.METERED_ENERGY, label: 'Metered Energy' },
];

export const HEAT_BALANCE_VIEW_LINKS: ViewLink[] = [
  { view: LossView.OPERATIONS, label: 'Operations' },
  { view: LossView.CHARGE_MATERIAL, label: 'Charge Material' },
  { view: LossView.FLUE_GAS, label: 'Flue Gas' },
  { view: LossView.WALL_LOSSES, label: 'Wall Losses' },
  { view: LossView.EXTENDED_SURFACE, label: 'Extended Surface' },
  { view: LossView.ATMOSPHERE, label: 'Atmosphere' },
  { view: LossView.FIXTURE, label: 'Fixture' },
  { view: LossView.COOLING, label: 'Cooling' },
  { view: LossView.OPENING, label: 'Opening' },
  { view: LossView.OTHER, label: 'Other' },
  { view: LossView.GAS_LEAKAGE, label: 'Gas Leakage' },
  { view: LossView.ENERGY_INPUT_EXHAUST_GAS, label: 'Energy Input Exhaust Gas' },
  { view: LossView.ENERGY_INPUT, label: 'Energy Input' },
  { view: LossView.EXHAUST_GAS, label: 'Exhaust Gas' },
  { view: LossView.SLAG, label: 'Slag' },
  { view: LossView.HEAT_SYSTEM_EFFICIENCY, label: 'Heat System Efficiency' },
];

/** Heat Balance views whose form takes a `scenario` input; each loss step adds its own once built. */
export const EXPERT_VIEW_LOSS_VIEWS: ReadonlySet<ProcessHeatingView> = new Set<LossView>([
  LossView.OPERATIONS,
  LossView.CHARGE_MATERIAL,
  LossView.WALL_LOSSES,
  LossView.EXTENDED_SURFACE,
  LossView.ATMOSPHERE,
  LossView.FIXTURE,
  LossView.COOLING,
  LossView.OPENING,
  LossView.OTHER,
  LossView.FLUE_GAS,
  LossView.GAS_LEAKAGE,
  LossView.ENERGY_INPUT_EXHAUST_GAS,
  LossView.ENERGY_INPUT,
  LossView.EXHAUST_GAS,
  LossView.SLAG,
  LossView.HEAT_SYSTEM_EFFICIENCY,
]);

export const ASSESSMENT_VIEW_LINKS: ViewLink[] = [
  { view: AssessmentView.EXPLORE_OPPORTUNITIES, label: 'Explore Opportunities' },
  { view: AssessmentView.EXPERT_VIEW, label: 'Expert View' },
];

export const REPORT_VIEW_LINKS: ViewLink[] = [
  { view: ReportView.ENERGY_SUMMARY, label: 'Energy Summary' },
  { view: ReportView.EXECUTIVE_SUMMARY, label: 'Executive Summary' },
  { view: ReportView.RESULTS_DATA, label: 'Result Data' },
  { view: ReportView.REPORT_GRAPHS, label: 'Report Graphs' },
  { view: ReportView.REPORT_SANKEY, label: 'Sankey' },
  { view: ReportView.INPUT_SUMMARY, label: 'Input Summary' },
  { view: ReportView.FACILITY_INFO, label: 'Facility Info' },
];

export const CALCULATORS_VIEW_LINKS: ViewLink[] = [
  { view: CalculatorsView.O2_ENRICHMENT, label: 'O2 Enrichment' },
  { view: CalculatorsView.FUEL_ELECTRICITY_EQUIVALENCY, label: 'Fuel to Electricity Equivalency' },
  { view: CalculatorsView.ORIFICE_METER, label: 'Orifice Meter Flow' },
  { view: CalculatorsView.UNIT_CONVERTER, label: 'Unit Converter' },
];

const FUEL_FIRED_ONLY_VIEWS: ReadonlySet<string> = new Set<string>([LossView.FLUE_GAS]);
const ELECTRO_STANDARD_ONLY_VIEWS: ReadonlySet<string> = new Set<string>([LossView.ENERGY_INPUT_EXHAUST_GAS]);
const EAF_ONLY_VIEWS: ReadonlySet<string> = new Set<string>([LossView.ENERGY_INPUT, LossView.EXHAUST_GAS, LossView.SLAG]);
const STEAM_CUSTOM_ONLY_VIEWS: ReadonlySet<string> = new Set<string>([LossView.HEAT_SYSTEM_EFFICIENCY]);

/**
 * @param view route view token
 * @param configuration the assessment's heating equipment configuration
 * @returns false when the view only applies to a different configuration
 */
export function isViewVisibleForConfiguration(view: string, configuration: HeatingEquipmentConfiguration): boolean {
  if (FUEL_FIRED_ONLY_VIEWS.has(view)) return configuration === HeatingEquipmentConfiguration.FUEL_FIRED;
  if (ELECTRO_STANDARD_ONLY_VIEWS.has(view)) return configuration === HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_STANDARD;
  if (EAF_ONLY_VIEWS.has(view)) return configuration === HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_EAF;
  if (STEAM_CUSTOM_ONLY_VIEWS.has(view)) {
    return configuration === HeatingEquipmentConfiguration.STEAM || configuration === HeatingEquipmentConfiguration.CUSTOM_ELECTROTECHNOLOGY;
  }
  return true;
}

export interface EnergySourceTabChanges {
  hidden: ViewLink[];
  added: ViewLink[];
}

/**
 * @param from configuration before the energy source change
 * @param to configuration after the energy source change
 * @returns Heat Balance tabs that only `from` shows (hidden) and only `to` shows (added)
 */
export function getEnergySourceTabChanges(from: HeatingEquipmentConfiguration, to: HeatingEquipmentConfiguration): EnergySourceTabChanges {
  const onlyVisibleFor = (shown: HeatingEquipmentConfiguration, notShown: HeatingEquipmentConfiguration) =>
    HEAT_BALANCE_VIEW_LINKS.filter(link => isViewVisibleForConfiguration(link.view, shown) && !isViewVisibleForConfiguration(link.view, notShown));
  return { hidden: onlyVisibleFor(from, to), added: onlyVisibleFor(to, from) };
}
