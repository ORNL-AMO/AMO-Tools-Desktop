import { ChangeDetectionStrategy, Component, computed, inject, Injector, Signal } from '@angular/core';
import { ModalDialogService } from '../../shared/modal-dialog.service';
import { ModificationService } from '../services/modification.service';
import { getModificationName, ProcessHeatingModification } from '../models/modification';
import { AUXILIARY_EQUIPMENT_VIEW, FUEL_SWITCHING_VIEW, isViewVisibleForConfiguration, LossView, ProcessHeatingView, ViewLink } from '../models/views';
import { getEnergySourceLabel } from '../models/energy-source';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { AssessmentScenario, isElectricArcFurnace } from '../services/scenario-settings.util';
import { ProcessHeatingUiService } from '../services/process-heating-ui.service';
import { ExpertViewTabStateService } from '../services/expert-view-tab-state.service';
import { ProcessHeatingValidityService } from '../services/process-heating-validity.service';
import { AddModificationComponent, DEFAULT_DESCRIPTION } from '../../shared/add-modification/add-modification.component';

@Component({
  selector: 'app-expert-view',
  standalone: false,
  templateUrl: './expert-view.component.html',
  styleUrl: './expert-view.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpertViewComponent {
  private readonly modalDialogService = inject(ModalDialogService);
  private readonly injector = inject(Injector);
  private readonly modificationService = inject(ModificationService);
  private readonly uiService = inject(ProcessHeatingUiService);
  private readonly tabStateService = inject(ExpertViewTabStateService);
  private readonly validityService = inject(ProcessHeatingValidityService);
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);

  readonly LossView = LossView;
  readonly AUXILIARY_EQUIPMENT_VIEW = AUXILIARY_EQUIPMENT_VIEW;
  readonly FUEL_SWITCHING_VIEW = FUEL_SWITCHING_VIEW;
  readonly selectedModification: Signal<ProcessHeatingModification | undefined> = this.modificationService.selectedModification;
  readonly tabs: Signal<ViewLink[]> = this.tabStateService.visibleExpertViewTabs;
  readonly selectedTab: Signal<ProcessHeatingView | undefined> = this.tabStateService.selectedExpertViewTab;
  readonly splitPercent: Signal<number | undefined> = this.uiService.expertViewSplitPercent;
  readonly baselinePanelFlex = computed(() => this.splitPercent() != null ? `0 0 ${this.splitPercent()}%` : null);
  readonly modificationPanelFlex = computed(() => this.splitPercent() != null ? '1 1 0%' : null);

  constructor() {
    // Returning to Expert View shows the tab selected earlier, which counts as a visit.
    this.tabStateService.markShownTabVisited();
  }

  selectTab(view: ProcessHeatingView): void {
    this.tabStateService.selectExpertViewTab(view);
  }

  setSplitPercent(percent: number): void {
    this.uiService.setExpertViewSplitPercent(percent);
  }

  /** Marks a tab whose step is invalid in the baseline or in the modification, since both are edited here. */
  isTabInvalid(link: ViewLink, modification: ProcessHeatingModification): boolean {
    return !this.validityService.isStepValid('baseline', link.view) || !this.validityService.isStepValid(modification.id, link.view);
  }

  /**
   * Marks a tab the user should visit, after an energy source change or an entry copied from another scenario. The first visit
   * clears the mark, but the tab stays orange while its energy source notice is shown, since the panel holds back its error until then.
   */
  needsVisit(link: ViewLink, modification: ProcessHeatingModification): boolean {
    return this.tabStateService.isTabToVisit(modification.id, link.view) || this.tabStateService.isEnergySourceNoticeShown(modification.id, link.view);
  }

  /** @returns the accessible name and tooltip for a marked tab, or null while it needs no attention */
  tabStatusLabel(link: ViewLink, modification: ProcessHeatingModification): string | null {
    if (this.needsVisit(link, modification)) {
      return `${link.label}, review the changes made to this tab`;
    }
    return this.isTabInvalid(link, modification) ? `${link.label}, has invalid inputs` : null;
  }

  /**
   * @param scenario 'baseline' or a modification id
   * @param scenarioName the scenario's display name
   * @returns a note on the selected tab's first visit after the scenario's energy source change marked it, or undefined
   */
  energySourceNoticeMessage(scenario: AssessmentScenario, scenarioName: string): string | undefined {
    const notice = this.tabStateService.energySourceNotice();
    const tab = this.tabs().find(link => link.view === this.selectedTab());
    const isNoticeForThisTab = !!tab && notice?.modificationId === scenario && notice.view === tab.view;
    if (!isNoticeForThisTab) {
      return undefined;
    }
    const energySource = getEnergySourceLabel(this.assessmentService.scenarioSettings(scenario));
    if (tab.view === LossView.OPERATIONS) {
      return `${scenarioName} switched to ${energySource}. Check the operating costs for the new energy source.`;
    }
    return `${tab.label} was added when ${scenarioName} switched to ${energySource}. Check that its entries are complete.`;
  }

  /** Counts the modification's entries, or the baseline's when the tab doesn't apply to the modification's energy source. */
  lossCount(link: ViewLink, modification: ProcessHeatingModification): number | undefined {
    const appliesToModification = isViewVisibleForConfiguration(link.view, this.assessmentService.scenarioConfiguration(modification.id));
    return this.uiService.lossCount(link.view, appliesToModification ? modification.id : 'baseline');
  }

  /**
   * @param scenario 'baseline' or a modification id
   * @param scenarioName the scenario's display name
   * @returns why the selected tab doesn't apply to the scenario, or undefined when it does
   */
  notApplicableMessage(scenario: AssessmentScenario, scenarioName: string): string | undefined {
    const tab = this.tabs().find(link => link.view === this.selectedTab());
    if (!tab) {
      return undefined;
    }
    const energySource = getEnergySourceLabel(this.assessmentService.scenarioSettings(scenario));
    if (tab.view === FUEL_SWITCHING_VIEW && this.isLockedToElectricArcFurnace(scenario)) {
      return `${scenarioName} uses ${energySource}, which can't switch energy source.`;
    }
    if (isViewVisibleForConfiguration(tab.view, this.assessmentService.scenarioConfiguration(scenario))) {
      return undefined;
    }
    return `${scenarioName} uses ${energySource}, which does not use ${tab.label}.`;
  }

  /** Once a modification exists, no scenario switches to or from Electric Arc Furnace, so a modification on an EAF baseline stays one. */
  private isLockedToElectricArcFurnace(scenario: AssessmentScenario): boolean {
    return scenario !== 'baseline' && isElectricArcFurnace(this.assessmentService.scenarioSettings('baseline'));
  }

  modificationName(modification: ProcessHeatingModification): string {
    return getModificationName(modification);
  }

  addModification(): void {
    const hasExistingModifications = this.modificationService.modifications().length > 0;
    this.modalDialogService.openModal(AddModificationComponent, {
      width: '800px',
      data: {
        themeClass: 'process-heating-assessment',
        description: hasExistingModifications ? '' : DEFAULT_DESCRIPTION,
        defaultName: this.modificationService.defaultModificationName(),
        onCreate: (name: string) => this.modificationService.addModification(name),
      },
    }, this.injector);
  }
}
