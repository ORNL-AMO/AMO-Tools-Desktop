import { computed, inject, Injectable, linkedSignal, Signal, signal } from '@angular/core';
import {
  AssessmentView, AUXILIARY_EQUIPMENT_VIEW_LINK, EXPERT_VIEW_LOSS_VIEWS, FUEL_SWITCHING_VIEW_LINK, HEAT_BALANCE_VIEW_LINKS, isViewVisibleForConfiguration,
  ProcessHeatingView, ViewLink,
} from '../models/views';
import { ProcessHeatingAssessmentService } from './process-heating-assessment.service';
import { ProcessHeatingUiService } from './process-heating-ui.service';
import { AssessmentScenario } from './scenario-settings.util';

export interface EnergySourceNotice {
  modificationId: string;
  view: ProcessHeatingView;
}

function copyWithoutView(views: ReadonlySet<ProcessHeatingView>, view: ProcessHeatingView): ReadonlySet<ProcessHeatingView> {
  const remaining = new Set(views);
  remaining.delete(view);
  return remaining;
}

/** Expert View's tab selection, the tabs an energy source change or copied entry asks the user to visit, and the energy source notice. */
@Injectable()
export class ExpertViewTabStateService {
  private readonly assessmentService = inject(ProcessHeatingAssessmentService);
  private readonly uiService = inject(ProcessHeatingUiService);

  /** Loss tabs used by the baseline or the selected modification, since their energy sources can differ. */
  readonly visibleExpertViewTabs: Signal<ViewLink[]> = computed(() => {
    const modificationId = this.uiService.selectedModificationId();
    const configurations = [this.assessmentService.heatingEquipmentConfiguration()];
    if (modificationId) {
      configurations.push(this.assessmentService.scenarioConfiguration(modificationId));
    }
    return [
      FUEL_SWITCHING_VIEW_LINK,
      ...HEAT_BALANCE_VIEW_LINKS.filter(link =>
        EXPERT_VIEW_LOSS_VIEWS.has(link.view) && configurations.some(configuration => isViewVisibleForConfiguration(link.view, configuration))
      ),
      AUXILIARY_EQUIPMENT_VIEW_LINK,
    ];
  });

  // Service-held so the selection survives leaving and returning to Expert View. Falls back to the
  // first tab when a configuration change hides the selected one.
  private readonly _selectedExpertViewTab = linkedSignal<ViewLink[], ProcessHeatingView | undefined>({
    source: this.visibleExpertViewTabs,
    computation: (tabs, previous) =>
      tabs.some(link => link.view === previous?.value) ? previous.value : tabs[0]?.view,
  });
  readonly selectedExpertViewTab: Signal<ProcessHeatingView | undefined> = this._selectedExpertViewTab.asReadonly();

  selectExpertViewTab(view: ProcessHeatingView): void {
    // Reselecting the shown tab isn't a new visit, and would clear its energy source notice.
    if (view === this._selectedExpertViewTab()) return;
    this._selectedExpertViewTab.set(view);
    this.markShownTabVisited();
  }

  // Session-only by design: a reload clears it, and it never reaches saved assessment data.
  private readonly tabsToVisit = signal<Record<string, ReadonlySet<ProcessHeatingView>>>({});
  private readonly tabsWithEnergySourceNotice = signal<Record<string, ReadonlySet<ProcessHeatingView>>>({});
  private readonly _energySourceNotice = signal<EnergySourceNotice | undefined>(undefined);
  /** A tab an energy source change marked, while Expert View shows it for the first time. */
  readonly energySourceNotice: Signal<EnergySourceNotice | undefined> = this._energySourceNotice.asReadonly();

  /**
   * Marks Expert View tabs a modification's energy source change asks the user to visit, replacing any earlier marks.
   * @param modificationId the modification whose energy source changed
   * @param views the tabs to visit, which explain the change on the first visit
   */
  markTabsToVisit(modificationId: string, views: ProcessHeatingView[]): void {
    this.tabsToVisit.update(current => ({ ...current, [modificationId]: new Set(views) }));
    this.tabsWithEnergySourceNotice.update(current => ({ ...current, [modificationId]: new Set(views) }));
  }

  /** Counts the tab Expert View shows for the selected modification as visited; called wherever the shown tab or modification changes. */
  markShownTabVisited(): void {
    const modificationId = this.uiService.selectedModificationId();
    const view = this.selectedExpertViewTab();
    const pending = modificationId ? this.tabsToVisit()[modificationId] : undefined;
    const withNotice = modificationId ? this.tabsWithEnergySourceNotice()[modificationId] : undefined;
    const isFirstVisitAfterChange = !!pending?.has(view) && !!withNotice?.has(view);
    this._energySourceNotice.set(isFirstVisitAfterChange ? { modificationId, view } : undefined);
    if (!pending?.has(view)) return;
    this.tabsToVisit.update(current => ({ ...current, [modificationId]: copyWithoutView(pending, view) }));
    if (withNotice?.has(view)) {
      this.tabsWithEnergySourceNotice.update(current => ({ ...current, [modificationId]: copyWithoutView(withNotice, view) }));
    }
  }

  /**
   * Marks a tab to visit on each modification, keeping earlier marks. While Expert View is open, the tab it shows
   * for the selected modification is skipped, since the user is looking at it.
   * @param modificationIds the modifications to mark
   * @param view the tab to visit
   */
  addTabToVisit(modificationIds: string[], view: ProcessHeatingView): void {
    const isShown = this.uiService.childView() === AssessmentView.EXPERT_VIEW && view === this.selectedExpertViewTab();
    const shownModificationId = isShown ? this.uiService.selectedModificationId() : undefined;
    const toMark = modificationIds.filter(id => id !== shownModificationId);
    if (toMark.length === 0) return;
    this.tabsToVisit.update(current => {
      const marked = { ...current };
      toMark.forEach(id => marked[id] = new Set([...(current[id] ?? []), view]));
      return marked;
    });
  }

  clearTabsToVisit(modificationId: string): void {
    const remaining = { ...this.tabsToVisit() };
    delete remaining[modificationId];
    this.tabsToVisit.set(remaining);
    const remainingWithNotice = { ...this.tabsWithEnergySourceNotice() };
    delete remainingWithNotice[modificationId];
    this.tabsWithEnergySourceNotice.set(remainingWithNotice);
    if (this._energySourceNotice()?.modificationId === modificationId) {
      this._energySourceNotice.set(undefined);
    }
  }

  /**
   * @param scenario 'baseline' or a modification id
   * @param view the tab to check
   * @returns whether Expert View shows the energy source notice on the scenario's tab
   */
  isEnergySourceNoticeShown(scenario: AssessmentScenario, view: ProcessHeatingView): boolean {
    const notice = this._energySourceNotice();
    return notice?.modificationId === scenario && notice.view === view;
  }

  isTabToVisit(modificationId: string, view: ProcessHeatingView): boolean {
    return !!this.tabsToVisit()[modificationId]?.has(view);
  }
}
