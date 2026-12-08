import { ChangeDetectionStrategy, Component, computed, inject, input, Signal } from '@angular/core';
import { Settings } from '../../../../shared/models/settings';
import { ProcessHeatingAssessmentService } from '../../../services/process-heating-assessment.service';
import { AssessmentScenario } from '../../../services/scenario-settings.util';
import { ProcessHeatingValidityService } from '../../../services/process-heating-validity.service';
import { ExpertViewTabStateService } from '../../../services/expert-view-tab-state.service';
import { LossView } from '../../../models/views';
import { reinitOnScenarioChange } from '../reinit-on-scenario-change';
import { EnergyInputExhaustGasCalculationService } from './energy-input-exhaust-gas-calculation.service';
import { EnergyInputExhaustGasFormService } from './energy-input-exhaust-gas-form.service';
import { EnergyInputExhaustGasService } from './energy-input-exhaust-gas.service';

@Component({
  selector: 'app-energy-input-exhaust-gas',
  standalone: false,
  templateUrl: './energy-input-exhaust-gas.component.html',
  styleUrl: './energy-input-exhaust-gas.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [EnergyInputExhaustGasService, EnergyInputExhaustGasFormService, EnergyInputExhaustGasCalculationService],
})
export class EnergyInputExhaustGasComponent {
  readonly scenario = input<AssessmentScenario>('baseline');

  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly validityService = inject(ProcessHeatingValidityService);
  private readonly tabStateService = inject(ExpertViewTabStateService);
  protected readonly service = inject(EnergyInputExhaustGasService);

  readonly settings: Signal<Settings> = this.assessmentService.settingsSignal;
  /** Waits while Expert View's energy source notice explains the newly added tab, so the first visit isn't met with an error. */
  readonly showsRequiredAlert: Signal<boolean> = computed(() =>
    this.validityService.requiresEnergyEntry(this.scenario()) && !this.tabStateService.isEnergySourceNoticeShown(this.scenario(), LossView.ENERGY_INPUT_EXHAUST_GAS));

  get resultsUnit(): string {
    const unit = this.settings()?.energyResultUnit;
    return unit === 'kWh' ? 'kW' : `${unit}/hr`;
  }

  constructor() {
    reinitOnScenarioChange(this.scenario, scenario => this.service.initialize(scenario));
  }
}
