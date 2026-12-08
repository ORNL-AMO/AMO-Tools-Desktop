import { ChangeDetectionStrategy, Component, computed, inject, input, Signal } from '@angular/core';
import { getModificationName } from '../../models/modification';
import { ModificationService } from '../../services/modification.service';
import { ProcessHeatingAssessmentService } from '../../services/process-heating-assessment.service';
import { ProcessHeatingResultsService } from '../../services/process-heating-results.service';
import { AssessmentScenario } from '../../services/scenario-settings.util';

/** Gross Heat Input at a glance, shown above the forms while the results panel is collapsed. */
@Component({
  selector: 'app-results-kpi-strip',
  standalone: false,
  templateUrl: './results-kpi-strip.component.html',
  styleUrl: './results-kpi-strip.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultsKpiStripComponent {
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly resultsService = inject(ProcessHeatingResultsService);
  private readonly modificationService = inject(ModificationService);

  /** 'baseline' on Baseline steps; the selected modification id on the Assessment step. */
  readonly scenario = input<AssessmentScenario>('baseline');

  /** Same unit and precision as the results panel's table. */
  readonly unit: Signal<string> = computed(() => `${this.assessmentService.settingsSignal().energyResultUnit}/hr`);
  readonly format: Signal<string> = computed(() =>
    ['MMBtu', 'GJ', 'kWh'].includes(this.assessmentService.settingsSignal().energyResultUnit?.trim() ?? '') ? '1.2-2' : '1.0-0'
  );

  readonly baseline: Signal<number | undefined> = computed(() => this.resultsService.scenarioResults('baseline')?.grossHeatInput);

  readonly modificationName: Signal<string | undefined> = computed(() => {
    const scenario = this.scenario();
    const modification = scenario === 'baseline' ? undefined : this.modificationService.modifications().find(item => item.id === scenario);
    return modification ? getModificationName(modification) : undefined;
  });

  readonly modification: Signal<number | undefined> = computed(() =>
    this.modificationName() ? this.resultsService.scenarioResults(this.scenario())?.grossHeatInput : undefined
  );

  /** Baseline minus modification, so a positive value is a saving */
  readonly savings: Signal<number | undefined> = computed(() => {
    const baseline = this.baseline();
    const modification = this.modification();
    return baseline != null && modification != null ? baseline - modification : undefined;
  });
}
