import { ChangeDetectionStrategy, Component, computed, inject, input, Signal, signal } from '@angular/core';
import { Notes } from '../models/phast';
import { AssessmentView, AUXILIARY_EQUIPMENT_VIEW, BaselineView, LOSS_VIEW_NOTES_KEY, MainView } from '../models/views';
import { AssessmentScenario } from '../services/scenario-settings.util';
import { ProcessHeatingUiService } from '../services/process-heating-ui.service';
import { ExpertViewTabStateService } from '../services/expert-view-tab-state.service';

type PanelTab = 'results' | 'help' | 'notes';

const PANEL_TAB_LABELS: Record<PanelTab, string> = { results: 'Results', help: 'Help', notes: 'Notes' };

@Component({
  selector: 'app-process-heating-results-panel',
  standalone: false,
  templateUrl: './results-panel.component.html',
  styleUrl: './results-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultsPanelComponent {
  private readonly uiService = inject(ProcessHeatingUiService);
  private readonly tabStateService = inject(ExpertViewTabStateService);

  readonly scenario = input<AssessmentScenario>('baseline');

  readonly isEnergyValidationView: Signal<boolean> = this.uiService.isEnergyValidationView;
  readonly isHeatBalanceView: Signal<boolean> = computed(() => this.uiService.childView() === BaselineView.HEAT_BALANCE);
  /** The Auxiliary Equipment baseline step, or its Expert View tab. */
  readonly isAuxiliaryEquipmentView: Signal<boolean> = computed(() =>
    this.uiService.childView() === BaselineView.AUXILIARY_EQUIPMENT
    || (this.uiService.childView() === AssessmentView.EXPERT_VIEW && this.tabStateService.selectedExpertViewTab() === AUXILIARY_EQUIPMENT_VIEW)
  );

  readonly showNotesTab: Signal<boolean> = computed(() => this.uiService.mainView() === MainView.ASSESSMENT);

  readonly notesKey: Signal<keyof Notes | undefined> = computed(() =>
    this.uiService.childView() === AssessmentView.EXPERT_VIEW
      ? LOSS_VIEW_NOTES_KEY[this.tabStateService.selectedExpertViewTab()]
      : this.uiService.exploreNotesKey()
  );

  readonly collapsed: Signal<boolean> = this.uiService.resultsPanelCollapsed;

  readonly showResultsTab: Signal<boolean> = computed(() => this.uiService.childView() !== BaselineView.ASSESSMENT_SETTINGS);

  private readonly selectedPanelTab = signal<PanelTab>('results');

  readonly activePanelTab: Signal<PanelTab> = computed(() =>
    this.selectedPanelTab() === 'results' && !this.showResultsTab() ? 'help' : this.selectedPanelTab()
  );

  /** Names the tab the collapsed panel opens to, since Assessment Settings has no Results tab */
  readonly collapsedLabel: Signal<string> = computed(() => PANEL_TAB_LABELS[this.activePanelTab()]);

  setPanelTab(tab: PanelTab): void {
    this.selectedPanelTab.set(tab);
  }

  toggleCollapsed(): void {
    this.uiService.toggleResultsPanel();
  }
}
