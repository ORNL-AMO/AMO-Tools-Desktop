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
  readonly resultsCollapsed: Signal<boolean> = inject(ProcessHeatingUiService).resultsPanelCollapsed;
}
