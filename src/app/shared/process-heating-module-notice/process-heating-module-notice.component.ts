import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** The strip both Process Heating modules show under their banner, offering the other module. */
@Component({
  selector: 'app-process-heating-module-notice',
  standalone: true,
  templateUrl: './process-heating-module-notice.component.html',
  styleUrl: './process-heating-module-notice.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProcessHeatingModuleNoticeComponent {
  readonly heading = input.required<string>();
  readonly message = input.required<string>();
  readonly linkText = input.required<string>();
  readonly dismissible = input(false);
  readonly linkClicked = output<void>();
  readonly dismissed = output<void>();
}
