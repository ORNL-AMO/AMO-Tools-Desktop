import { ChangeDetectionStrategy, Component, computed, inject, input, Signal } from '@angular/core';
import { Settings } from '../../../../shared/models/settings';
import { ProcessHeatingAssessmentService } from '../../../services/process-heating-assessment.service';
import { AssessmentScenario } from '../../../services/scenario-settings.util';
import { ProcessHeatingValidityService } from '../../../services/process-heating-validity.service';
import { ExpertViewTabStateService } from '../../../services/expert-view-tab-state.service';
import { LossView } from '../../../models/views';
import { reinitOnScenarioChange } from '../reinit-on-scenario-change';
import { EnergyInputCalculationService } from './energy-input-calculation.service';
import { EnergyInputFormService } from './energy-input-form.service';
import { EnergyInputService } from './energy-input.service';

@Component({
  selector: 'app-energy-input',
  standalone: false,
  templateUrl: './energy-input.component.html',
  styleUrl: './energy-input.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [EnergyInputService, EnergyInputFormService, EnergyInputCalculationService],
})
export class EnergyInputComponent {
  readonly scenario = input<AssessmentScenario>('baseline');

  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly validityService = inject(ProcessHeatingValidityService);
  private readonly tabStateService = inject(ExpertViewTabStateService);
  protected readonly service = inject(EnergyInputService);

  readonly settings: Signal<Settings> = this.assessmentService.settingsSignal;
  /** Waits while Expert View's energy source notice explains the newly added tab, so the first visit isn't met with an error. */
  readonly showsRequiredAlert: Signal<boolean> = computed(() =>
    this.validityService.requiresEnergyEntry(this.scenario()) && !this.tabStateService.isEnergySourceNoticeShown(this.scenario(), LossView.ENERGY_INPUT));

  get resultsUnit(): string {
    const unit = this.settings()?.energyResultUnit;
    return unit === 'kWh' ? 'kW' : `${unit}/hr`;
  }

  constructor() {
    reinitOnScenarioChange(this.scenario, scenario => this.service.initialize(scenario));
  }
}
