import { ChangeDetectionStrategy, Component, inject, Signal } from '@angular/core';
import { ProcessHeatingUiService } from '../services/process-heating-ui.service';

@Component({
  selector: 'app-energy-validation',
  standalone: false,
  templateUrl: './energy-validation.component.html',
  styleUrl: './energy-validation.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'height: 100%; display: flex; flex-direction: column; overflow: hidden;' }
})
export class EnergyValidationComponent {
  private readonly uiService = inject(ProcessHeatingUiService);

  readonly resultsCollapsed: Signal<boolean> = this.uiService.resultsPanelCollapsed;
  readonly formPanelFlex: Signal<string | null> = this.uiService.formPanelFlex;
  readonly resultsPanelFlex: Signal<string | null> = this.uiService.resultsPanelFlex;
  readonly formPanelPercent: Signal<number | undefined> = this.uiService.formPanelPercent;

  setFormPanelPercent(percent: number): void {
    this.uiService.setFormPanelPercent(percent);
  }

  toggleResults(): void {
    this.uiService.toggleResultsPanel();
  }
}
