import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, Signal } from '@angular/core';
import { ExploreOpportunityCategory, PHAST } from '../../models/phast';
import { ModificationService } from '../../services/modification.service';
import { ProcessHeatingAssessmentService } from '../../services/process-heating-assessment.service';
import { EXPLORE_OPPORTUNITY_DISPLAY_NAMES } from '../opportunity-differences.util';

export const HEAT_SYSTEM_EFFICIENCY_DISPLAY_NAME = EXPLORE_OPPORTUNITY_DISPLAY_NAMES[ExploreOpportunityCategory.EfficiencyData];
export const OUT_OF_RANGE_WARNING = 'Value must be greater than 0 and no more than 100.';

@Component({
  selector: 'app-heat-system-efficiency-opportunity',
  standalone: false,
  templateUrl: './heat-system-efficiency-opportunity.component.html',
  styleUrl: './heat-system-efficiency-opportunity.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeatSystemEfficiencyOpportunityComponent {
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly modificationService = inject(ModificationService);

  readonly displayName = HEAT_SYSTEM_EFFICIENCY_DISPLAY_NAME;

  readonly useOpportunity: Signal<boolean> = computed(() => this.modificationService.isExploreOpportunitySelected(ExploreOpportunityCategory.EfficiencyData));

  readonly baselineValue: Signal<number | undefined> = computed(() => this.assessmentService.scenarioPhastSignal('baseline')?.systemEfficiency);

  private readonly modification: Signal<PHAST | undefined> = computed(() => {
    const modificationId = this.modificationService.selectedModificationId();
    return modificationId ? this.assessmentService.scenarioPhastSignal(modificationId) : undefined;
  });

  readonly modificationValue: Signal<number | undefined> = computed(() => this.modification()?.systemEfficiency);

  private readonly warningState = linkedSignal<string | undefined, string | null>({
    source: this.modificationService.selectedModificationId,
    computation: () => null,
  });

  readonly warning: Signal<string | null> = this.warningState.asReadonly();

  toggleOpportunity(hasOpportunity: boolean): void {
    const modificationId = this.modificationService.selectedModificationId();
    if (!modificationId) {
      return;
    }
    this.modificationService.setExploreOpportunityFlag(modificationId, ExploreOpportunityCategory.EfficiencyData, {
      hasOpportunity,
      display: HEAT_SYSTEM_EFFICIENCY_DISPLAY_NAME,
    });
    if (!hasOpportunity) {
      this.warningState.set(null);
      this.resetToBaseline(modificationId);
    }
  }

  /** Rejects values outside the baseline form's bounds (greater than 0, at most 100) so they never reach results. */
  setModificationValue(value: number): void {
    const modificationId = this.modificationService.selectedModificationId();
    if (Number.isNaN(value) || !modificationId) {
      return;
    }
    if (value <= 0 || value > 100) {
      this.warningState.set(OUT_OF_RANGE_WARNING);
      return;
    }
    this.warningState.set(null);
    this.modificationService.keepExploreOpportunitySelected(ExploreOpportunityCategory.EfficiencyData);
    this.assessmentService.updateModificationProperty(modificationId, 'systemEfficiency', value);
  }

  private resetToBaseline(modificationId: string): void {
    if (this.modificationValue() !== this.baselineValue()) {
      this.assessmentService.updateModificationProperty(modificationId, 'systemEfficiency', this.baselineValue());
    }
  }
}
