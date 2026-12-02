import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, Injector, linkedSignal, Signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { isEqual } from 'lodash';
import { DialogRef } from '@angular/cdk/dialog';
import { OperatingCosts, OperatingHours } from '../../../shared/models/operations';
import { Settings } from '../../../shared/models/settings';
import { ModalDialogService } from '../../../shared/modal-dialog.service';
import { OperatingHoursComponent, OperatingHoursDialogData } from '../../../shared/operating-hours/operating-hours.component';
import { ExploreOpportunityCategory, PHAST } from '../../models/phast';
import { HeatingSystemEnergyType } from '../../models/views';
import { AssessmentScenario, deriveHeatingSystemEnergyType } from '../../services/scenario-settings.util';
import { ModificationService } from '../../services/modification.service';
import { ProcessHeatingAssessmentService } from '../../services/process-heating-assessment.service';
import { HOURS_PER_YEAR } from '../../../shared/app-constants';
import { EXPLORE_OPPORTUNITY_DISPLAY_NAMES } from '../opportunity-differences.util';

export const OPERATIONS_DISPLAY_NAME = EXPLORE_OPPORTUNITY_DISPLAY_NAMES[ExploreOpportunityCategory.Operations];

export type OperationsOpportunitySection = 'operatingHours' | 'fuelCost' | 'steamCost' | 'electricityCost' | 'coalCarbonCost' | 'electrodeCost' | 'otherFuelCost';
// Derived so the cost sections stay in step with the section union.
type OperatingCostSection = Exclude<OperationsOpportunitySection, 'operatingHours'>;

interface OperationsSectionDefinition {
  section: OperationsOpportunitySection;
  checkboxLabel: string;
  fieldLabel: string;
  imperialUnit: string;
  metricUnit: string;
}

const SECTION_DEFINITIONS: readonly OperationsSectionDefinition[] = [
  { section: 'operatingHours', checkboxLabel: 'Modify Operating Hours', fieldLabel: 'Operating Hours', imperialUnit: 'hrs/yr', metricUnit: 'hrs/yr' },
  { section: 'fuelCost', checkboxLabel: 'Modify Fuel Costs', fieldLabel: 'Fuel Costs', imperialUnit: '$/MMBtu', metricUnit: '$/GJ' },
  { section: 'steamCost', checkboxLabel: 'Modify Steam Costs', fieldLabel: 'Steam Costs', imperialUnit: '$/MMBtu', metricUnit: '$/GJ' },
  { section: 'electricityCost', checkboxLabel: 'Modify Electricity Costs', fieldLabel: 'Electricity Costs', imperialUnit: '$/kWh', metricUnit: '$/kWh' },
  { section: 'coalCarbonCost', checkboxLabel: 'Modify Coal Carbon Costs', fieldLabel: 'Coal Carbon Costs', imperialUnit: '$/lb', metricUnit: '$/kg' },
  { section: 'electrodeCost', checkboxLabel: 'Modify Electrode Costs', fieldLabel: 'Electrode Costs', imperialUnit: '$/lb', metricUnit: '$/kg' },
  { section: 'otherFuelCost', checkboxLabel: 'Modify Other Fuel Costs', fieldLabel: 'Other Fuel Costs', imperialUnit: '$/MMBtu', metricUnit: '$/GJ' },
];

const ALL_SECTIONS: readonly OperationsOpportunitySection[] = SECTION_DEFINITIONS.map(({ section }) => section);

const OUT_OF_RANGE_WARNINGS: Record<OperationsOpportunitySection, string> = {
  operatingHours: `Operating hours must be between 0 and ${HOURS_PER_YEAR}. The entered value is not applied.`,
  fuelCost: 'Fuel cost must be 0 or greater. The entered value is not applied.',
  steamCost: 'Steam cost must be 0 or greater. The entered value is not applied.',
  electricityCost: 'Electricity cost must be 0 or greater. The entered value is not applied.',
  coalCarbonCost: 'Coal carbon cost must be 0 or greater. The entered value is not applied.',
  electrodeCost: 'Electrode cost must be 0 or greater. The entered value is not applied.',
  otherFuelCost: 'Other fuel cost must be 0 or greater. The entered value is not applied.',
};

/**
 * Each scenario shows only the prices of the energy sources it uses; operating hours and electricity always apply.
 * @param section operations section
 * @param energyType the scenario's energy source
 * @returns whether the scenario uses the section
 */
function isSectionUsed(section: OperationsOpportunitySection, energyType: HeatingSystemEnergyType): boolean {
  switch (section) {
    case 'fuelCost':
      return !energyType.isSteam;
    case 'steamCost':
      return energyType.isSteam;
    case 'coalCarbonCost':
    case 'electrodeCost':
    case 'otherFuelCost':
      return energyType.isEAF;
    default:
      return true;
  }
}

function isWithinBounds(section: OperationsOpportunitySection, value: number): boolean {
  return value >= 0 && (section !== 'operatingHours' || value <= HOURS_PER_YEAR);
}

function readSectionValue(phast: PHAST | undefined, section: OperationsOpportunitySection): number | undefined {
  return section === 'operatingHours' ? phast?.operatingHours?.hoursPerYear : phast?.operatingCosts?.[section];
}

@Component({
  selector: 'app-operations-opportunity',
  standalone: false,
  templateUrl: './operations-opportunity.component.html',
  styleUrl: './operations-opportunity.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OperationsOpportunityComponent {
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly modificationService = inject(ModificationService);
  private readonly modalDialogService = inject(ModalDialogService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly displayName = OPERATIONS_DISPLAY_NAME;
  readonly settings: Signal<Settings> = this.assessmentService.settingsSignal;

  readonly useOpportunity: Signal<boolean> = computed(() => this.modificationService.isExploreOpportunitySelected(ExploreOpportunityCategory.Operations));

  private readonly baseline: Signal<PHAST | undefined> = computed(() => this.assessmentService.scenarioPhastSignal('baseline'));

  private readonly modification: Signal<PHAST | undefined> = computed(() => {
    const modificationId = this.modificationService.selectedModificationId();
    return modificationId ? this.assessmentService.scenarioPhastSignal(modificationId) : undefined;
  });

  /** Seeded per modification from which sections already differ from baseline, then user-driven. */
  private readonly expandedSections = linkedSignal<string | undefined, ReadonlySet<OperationsOpportunitySection>>({
    source: this.modificationService.selectedModificationId,
    computation: () => untracked(() => new Set(ALL_SECTIONS.filter(section => this.differsFromBaseline(section)))),
  });

  /** Sections whose last entry was out of range and not saved; cleared when the modification changes. */
  private readonly rejectedSections = linkedSignal<string | undefined, ReadonlySet<OperationsOpportunitySection>>({
    source: this.modificationService.selectedModificationId,
    computation: () => new Set(),
  });

  /** Shows a section when the modification's energy source uses it, and its baseline value only when the baseline's does. */
  readonly sections = computed(() => {
    const imperial = this.settings().unitsOfMeasure === 'Imperial';
    const expanded = this.expandedSections();
    const rejected = this.rejectedSections();
    const baselineEnergyType = this.energyType('baseline');
    const modificationId = this.modificationService.selectedModificationId();
    const modificationEnergyType = modificationId ? this.energyType(modificationId) : baselineEnergyType;
    return SECTION_DEFINITIONS
      .filter(definition => isSectionUsed(definition.section, modificationEnergyType))
      .map(definition => ({
        ...definition,
        unit: imperial ? definition.imperialUnit : definition.metricUnit,
        expanded: expanded.has(definition.section),
        baselineValue: isSectionUsed(definition.section, baselineEnergyType) ? readSectionValue(this.baseline(), definition.section) : undefined,
        modificationValue: readSectionValue(this.modification(), definition.section),
        warning: rejected.has(definition.section) ? OUT_OF_RANGE_WARNINGS[definition.section] : null,
      }));
  });

  private energyType(scenario: AssessmentScenario): HeatingSystemEnergyType {
    return deriveHeatingSystemEnergyType(this.assessmentService.scenarioConfiguration(scenario));
  }

  toggleOpportunity(hasOpportunity: boolean): void {
    const modificationId = this.modificationService.selectedModificationId();
    if (!modificationId) {
      return;
    }
    this.modificationService.setExploreOpportunityFlag(modificationId, ExploreOpportunityCategory.Operations, {
      hasOpportunity,
      display: OPERATIONS_DISPLAY_NAME,
    });
    if (!hasOpportunity) {
      this.expandedSections.set(new Set());
      this.rejectedSections.set(new Set());
      this.resetToBaseline(ALL_SECTIONS);
    }
  }

  toggleSection(section: OperationsOpportunitySection, show: boolean): void {
    this.expandedSections.update(sections => {
      const updated = new Set(sections);
      if (show) {
        updated.add(section);
      } else {
        updated.delete(section);
      }
      return updated;
    });
    if (!show) {
      this.setRejected(section, false);
      this.resetToBaseline([section]);
    }
  }

  setModificationValue(section: OperationsOpportunitySection, value: number): void {
    const modification = this.modification();
    const modificationId = this.modificationService.selectedModificationId();
    if (Number.isNaN(value) || !modification || !modificationId) {
      return;
    }
    const withinBounds = isWithinBounds(section, value);
    this.setRejected(section, !withinBounds);
    if (!withinBounds) {
      return;
    }
    this.modificationService.keepExploreOpportunitySelected(ExploreOpportunityCategory.Operations);
    if (section === 'operatingHours') {
      this.assessmentService.updateModificationProperty(modificationId, 'operatingHours', { ...modification.operatingHours, hoursPerYear: value });
    } else {
      this.assessmentService.updateModificationProperty(modificationId, 'operatingCosts', { ...modification.operatingCosts, [section]: value });
    }
  }

  openOperatingHoursModal(): void {
    const data: OperatingHoursDialogData = {
      operatingHours: this.modification()?.operatingHours,
      showMinutesSeconds: false,
    };
    const dialogRef: DialogRef<OperatingHours, OperatingHoursComponent> = this.modalDialogService.openModal<OperatingHours, OperatingHoursDialogData, OperatingHoursComponent>(
      OperatingHoursComponent, { data }, this.injector,
    );
    dialogRef.closed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(operatingHours => {
      if (operatingHours) {
        this.saveOperatingHours(operatingHours);
      }
    });
  }

  private saveOperatingHours(operatingHours: OperatingHours): void {
    const modificationId = this.modificationService.selectedModificationId();
    if (modificationId) {
      this.modificationService.keepExploreOpportunitySelected(ExploreOpportunityCategory.Operations);
      this.assessmentService.updateModificationProperty(modificationId, 'operatingHours', { ...this.modification()?.operatingHours, ...operatingHours });
    }
  }

  private setRejected(section: OperationsOpportunitySection, rejected: boolean): void {
    this.rejectedSections.update(sections => {
      const updated = new Set(sections);
      if (rejected) {
        updated.add(section);
      } else {
        updated.delete(section);
      }
      return updated;
    });
  }

  private differsFromBaseline(section: OperationsOpportunitySection): boolean {
    return readSectionValue(this.baseline(), section) !== readSectionValue(this.modification(), section);
  }

  /** The hours calculator writes weeks, days and hours per day too, so a reset compares the whole object. */
  private differsForReset(section: OperationsOpportunitySection): boolean {
    return section === 'operatingHours'
      ? !isEqual(this.baseline()?.operatingHours, this.modification()?.operatingHours)
      : this.differsFromBaseline(section);
  }

  private resetToBaseline(sections: readonly OperationsOpportunitySection[]): void {
    const modificationId = this.modificationService.selectedModificationId();
    const modification = this.modification();
    const baseline = this.baseline();
    const changedSections = sections.filter(section => this.differsForReset(section));
    if (!modificationId || !modification || !changedSections.length) {
      return;
    }
    if (changedSections.includes('operatingHours')) {
      this.assessmentService.updateModificationProperty(modificationId, 'operatingHours', baseline?.operatingHours);
    }
    const costSections = changedSections.filter((section): section is OperatingCostSection => section !== 'operatingHours');
    if (costSections.length) {
      const baselineCosts: Partial<OperatingCosts> = Object.fromEntries(costSections.map(section => [section, baseline?.operatingCosts?.[section]]));
      this.assessmentService.updateModificationProperty(modificationId, 'operatingCosts', { ...modification.operatingCosts, ...baselineCosts });
    }
  }
}
