import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { EnergySourceMarker } from '../models/energy-source';

/** The icon beside a row or section only some scenarios use. It holds no text, so copied tables leave it out. */
@Component({
  selector: 'app-energy-source-marker',
  standalone: false,
  templateUrl: './energy-source-marker.component.html',
  styleUrl: './energy-source-marker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EnergySourceMarkerComponent {
  readonly marker = input.required<EnergySourceMarker>();
}
