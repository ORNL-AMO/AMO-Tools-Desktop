import { ChangeDetectionStrategy, Component, inject, Signal } from '@angular/core';
import { ProcessHeatingUiService } from '../services/process-heating-ui.service';

@Component({
  selector: 'app-heat-balance',
  standalone: false,
  templateUrl: './heat-balance.component.html',
  styleUrl: './heat-balance.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'height: 100%; display: flex; flex-direction: column; overflow: hidden;' }
})
export class HeatBalanceComponent {
  readonly resultsCollapsed: Signal<boolean> = inject(ProcessHeatingUiService).resultsPanelCollapsed;
}
