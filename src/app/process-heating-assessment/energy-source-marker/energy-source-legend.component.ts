import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { EnergySourceMarker, uniqueEnergySourceMarkers } from '../models/energy-source';

/** Explains the energy source markers a table shows; renders nothing when it shows none. */
@Component({
  selector: 'app-energy-source-legend',
  standalone: false,
  templateUrl: './energy-source-legend.component.html',
  styleUrl: './energy-source-legend.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EnergySourceLegendComponent {
  /** The table's rows or sections, in order; only some carry a marker. */
  readonly rows = input.required<readonly { marker?: EnergySourceMarker }[]>();

  readonly legendMarkers = computed(() => uniqueEnergySourceMarkers(this.rows().map(row => row.marker)));
}
