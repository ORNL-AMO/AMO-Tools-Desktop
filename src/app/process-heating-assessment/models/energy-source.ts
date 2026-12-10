import { Settings } from '../../shared/models/settings';
import { ReportTableRow } from '../../shared/report-builder/models/report-ui-models';

export interface EnergySourceTypeOption {
  value: string;
  label: string;
}

export const ENERGY_SOURCE_TYPE_OPTIONS: readonly EnergySourceTypeOption[] = [
  { value: 'Fuel', label: 'Fuel-fired' },
  { value: 'Electricity', label: 'Electrotechnology' },
  { value: 'Steam', label: 'Steam-based' },
];

/**
 * @param settings a scenario's settings
 * @returns Font Awesome icon class for the energy source: a flame for fuel, a bolt for electricity, a cloud for steam
 */
export function getEnergySourceIcon(settings: Settings): string {
  if (settings.energySourceType === 'Electricity') {
    return 'fa-bolt';
  }
  return settings.energySourceType === 'Steam' ? 'fa-cloud' : 'fa-fire';
}

/**
 * @param settings a scenario's settings
 * @returns the energy source as the settings screen words it, with the furnace type for Electrotechnology
 */
export function getEnergySourceLabel(settings: Settings): string {
  if (settings.energySourceType === 'Electricity') {
    return `Electrotechnology (${settings.furnaceType})`;
  }
  return settings.energySourceType === 'Steam' ? 'Steam-based' : 'Fuel-fired';
}

/**
 * @param baselineSettings the baseline's settings
 * @param modificationSettings the modification's settings, with its own energy source applied
 * @returns whether the modification uses another energy source, or another Electrotechnology furnace, than the baseline
 */
export function hasSwitchedEnergySource(baselineSettings: Settings, modificationSettings: Settings): boolean {
  return getEnergySourceLabel(baselineSettings) !== getEnergySourceLabel(modificationSettings);
}

/** A scenario's name and settings, for naming the scenarios that use a row. */
export interface NamedScenarioSettings {
  name: string;
  settings: Settings;
}

/** Marks a row or section that only some scenarios use, with the energy sources of those scenarios. */
export interface EnergySourceMarker {
  icon: string;
  energySource: string;
  scenarioNames: string;
  label: string;
}

/** A report row that can carry an energy source marker. */
export interface EnergySourceMarkedRow extends ReportTableRow {
  marker?: EnergySourceMarker;
}

/**
 * @param users the scenarios that use the row
 * @param scenarioCount how many scenarios the table compares
 * @returns a marker naming the scenarios that use the row, or undefined when every scenario or none uses it
 */
export function getEnergySourceMarker(users: NamedScenarioSettings[], scenarioCount: number): EnergySourceMarker | undefined {
  if (users.length === 0 || users.length === scenarioCount) {
    return undefined;
  }
  const energySource = [...new Set(users.map(user => getEnergySourceLabel(user.settings)))].join(', ');
  const scenarioNames = users.map(user => user.name).join(', ');
  return { icon: getEnergySourceIcon(users[0].settings), energySource, scenarioNames, label: `Only used by ${scenarioNames} (${energySource})` };
}

/**
 * @param markers row markers, in row order
 * @returns each distinct marker once, in row order
 */
export function uniqueEnergySourceMarkers(markers: (EnergySourceMarker | undefined)[]): EnergySourceMarker[] {
  const byLabel = new Map<string, EnergySourceMarker>();
  markers.forEach(marker => {
    if (marker && !byLabel.has(marker.label)) {
      byLabel.set(marker.label, marker);
    }
  });
  return [...byLabel.values()];
}
