import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Settings } from '../../../shared/models/settings';
import { getEnergySourceLabel } from '../../models/energy-source';
import { getEnergySourceTabChanges, ViewLink } from '../../models/views';
import { deriveHeatingEquipmentConfiguration } from '../../services/scenario-settings.util';

/** A modification with its own energy source selection, which a baseline change leaves as is. */
export interface KeptEnergySource {
  modificationName: string;
  energySource: string;
}

export interface EnergySourceChangeDialogData {
  scenarioName: string;
  fromEnergySource: string;
  toEnergySource: string;
  hiddenTabs: ViewLink[];
  addedTabs: ViewLink[];
  hasInheritingModifications: boolean;
  keptEnergySources: KeptEnergySource[];
  followingModificationNames: string[];
}

export interface EnergySourceChange {
  /** 'Baseline' or the modification's name */
  scenarioName: string;
  /** The scenario's settings before the change */
  current: Settings;
  /** The scenario's settings after the change */
  next: Settings;
  /** Whether modifications without their own energy source will follow the change; baseline changes only */
  hasInheritingModifications?: boolean;
  /** Modifications with their own energy source selection; baseline changes only */
  keptEnergySources?: KeptEnergySource[];
  /** Modifications whose own energy source matches the new baseline, so they follow it from now on; baseline changes only */
  followingModificationNames?: string[];
}

export function buildEnergySourceChangeDialogData(change: EnergySourceChange): EnergySourceChangeDialogData {
  const { scenarioName, current, next, hasInheritingModifications = false, keptEnergySources = [], followingModificationNames = [] } = change;
  const { hidden, added } = getEnergySourceTabChanges(deriveHeatingEquipmentConfiguration(current), deriveHeatingEquipmentConfiguration(next));
  return {
    scenarioName,
    fromEnergySource: getEnergySourceLabel(current),
    toEnergySource: getEnergySourceLabel(next),
    hiddenTabs: hidden,
    addedTabs: added,
    hasInheritingModifications,
    keptEnergySources,
    followingModificationNames,
  };
}

function describeFollowingModifications(names: string[], toEnergySource: string): string {
  const verb = names.length === 1 ? 'uses' : 'use';
  return `${names.join(', ')} already ${verb} ${toEnergySource} and will follow the baseline from now on.`;
}

/**
 * Confirms an energy source change and lists the Heat Balance tabs it hides and adds.
 * Closes with `true` when confirmed and no result when cancelled.
 */
@Component({
  selector: 'app-energy-source-change-dialog',
  standalone: true,
  templateUrl: './energy-source-change-dialog.component.html',
  styleUrl: './energy-source-change-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EnergySourceChangeDialogComponent {
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  readonly data = inject<EnergySourceChangeDialogData>(DIALOG_DATA);
  readonly followingModificationsNote = describeFollowingModifications(this.data.followingModificationNames, this.data.toEnergySource);

  close(confirmed?: boolean): void {
    this.dialogRef.close(confirmed);
  }
}
