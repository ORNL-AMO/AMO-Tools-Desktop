import { computed, inject, Injectable, linkedSignal, Signal, signal, WritableSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { ROUTE_TOKENS } from '../constants/process-heating-routes';
import { resolveSelectedModificationId } from '../models/modification';
import { Notes } from '../models/phast';
import { AssessmentView, AUXILIARY_EQUIPMENT_VIEW, AUXILIARY_EQUIPMENT_VIEW_LINK, BaselineView, EnergyValidationView, EXPERT_VIEW_LOSS_VIEWS, FUEL_SWITCHING_VIEW_LINK, HEAT_BALANCE_VIEW_LINKS, HeatingEquipmentConfiguration, isViewVisibleForConfiguration, LOSS_VIEW_KEYS, LossView, MainView, ProcessHeatingView, ReportView, ViewLink } from '../models/views';
import { ProcessHeatingRouteData, STEPPED_ROUTES } from '../routing/stepped-routes';
import { ProcessHeatingAssessmentService } from './process-heating-assessment.service';
import { AssessmentScenario } from './scenario-settings.util';
import { ProcessHeatingValidityService } from './process-heating-validity.service';
export { MainView, BaselineView, EnergyValidationView, AssessmentView, ReportView, LossView, HeatingEquipmentConfiguration, ProcessHeatingView, ViewLink, MAIN_VIEW_LINKS, BASELINE_VIEW_LINKS, HEAT_BALANCE_VIEW_LINKS, REPORT_VIEW_LINKS } from '../models/views';

const ENERGY_VALIDATION_VIEWS: ReadonlySet<string> = new Set<string>(Object.values(EnergyValidationView));

export interface EnergySourceNotice {
  modificationId: string;
  view: ProcessHeatingView;
}

function copyWithoutView(views: ReadonlySet<ProcessHeatingView>, view: ProcessHeatingView): ReadonlySet<ProcessHeatingView> {
  const remaining = new Set(views);
  remaining.delete(view);
  return remaining;
}

@Injectable()
export class ProcessHeatingUiService {
  private readonly router = inject(Router);
  private readonly processHeatingAssessmentService = inject(ProcessHeatingAssessmentService);
  private readonly validityService = inject(ProcessHeatingValidityService);

  private readonly STEPPED_ROUTES = inject(STEPPED_ROUTES);

  private readonly REQUIRES_VALID_BASELINE_VIEWS: ReadonlySet<string> = new Set<string>([
    MainView.ASSESSMENT, MainView.DIAGRAM, MainView.REPORT, MainView.SANKEY, ...Object.values(AssessmentView), ...Object.values(ReportView),
  ]);

  // Derived from assessment settings - energySourceType + furnaceType determine the active tab set
  readonly heatingSystemConfigurationSignal: Signal<HeatingEquipmentConfiguration> =
    this.processHeatingAssessmentService.heatingEquipmentConfiguration;
    
  activeModificationIdSignal: WritableSignal<string | undefined> = signal<string | undefined>(undefined);

  readonly selectedModificationId: Signal<string | undefined> = computed(() =>
    resolveSelectedModificationId(this.processHeatingAssessmentService.processHeatingSignal()?.modifications ?? [], this.activeModificationIdSignal())
  );

  // UI state signals
  // Reset on navigation so a field focused on one view doesn't keep its help showing on the next.
  focusedFieldSignal: WritableSignal<string> = linkedSignal({
    source: () => `${this.childView()}/${this.lossSubView()}`,
    computation: () => 'default',
  });
  helpTextFieldSignal: WritableSignal<string> = signal<string>('default');
  modalOpenSignal: WritableSignal<boolean> = signal<boolean>(false);
  showModificationListModalSignal: WritableSignal<boolean> = signal<boolean>(false);
  showAddModificationModalSignal: WritableSignal<boolean> = signal<boolean>(false);
  showExportModalSignal: WritableSignal<boolean> = signal<boolean>(false);

  private readonly exploreNotesFocus = signal<{ modificationId: string | undefined; key: keyof Notes } | undefined>(undefined);

  /** Notes field of the Explore Opportunities section last focused for the active modification. */
  readonly exploreNotesKey: Signal<keyof Notes | undefined> = computed(() => {
    const focus = this.exploreNotesFocus();
    return focus?.modificationId === this.activeModificationIdSignal() ? focus?.key : undefined;
  });

  setExploreNotesKey(key: keyof Notes): void {
    this.exploreNotesFocus.set({ modificationId: this.activeModificationIdSignal(), key });
  }

  readonly isAssessmentSettingsValidSignal: Signal<boolean> = this.validityService.isAssessmentSettingsValid;
  readonly isHeatBalanceValidSignal: Signal<boolean> = computed(() => this.validityService.scenarioValidity('baseline').isValid);

  /** Why Assessment, Diagram, Report and Sankey are disabled; undefined while the settings and baseline are valid. */
  readonly blockedReason: Signal<string | undefined> = computed(() => {
    const invalidSteps = [
      ...(this.isAssessmentSettingsValidSignal() ? [] : ['Assessment Settings']),
      ...this.validityService.invalidStepLabels('baseline'),
    ];
    return invalidSteps.length ? `Fix invalid inputs in: ${invalidSteps.join(', ')}` : undefined;
  });

  // Loss tabs filtered to the active HeatingSystemConfiguration
  readonly visibleHeatBalanceTabs: Signal<ViewLink[]> = computed(() =>
    HEAT_BALANCE_VIEW_LINKS.filter(link => this.isTabVisibleForHeatingEquipmentConfiguration(link.view))
  );

  /** Loss tabs used by the baseline or the selected modification, since their energy sources can differ. */
  readonly visibleExpertViewTabs: Signal<ViewLink[]> = computed(() => {
    const modificationId = this.selectedModificationId();
    const configurations = [this.heatingSystemConfigurationSignal()];
    if (modificationId) {
      configurations.push(this.processHeatingAssessmentService.scenarioConfiguration(modificationId));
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
    const modificationId = this.selectedModificationId();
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
    const isShown = this.childView() === AssessmentView.EXPERT_VIEW && view === this.selectedExpertViewTab();
    const shownModificationId = isShown ? this.selectedModificationId() : undefined;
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

  private getActiveRouteData(): ProcessHeatingRouteData {
    let snapshot = this.router.routerState.snapshot.root;
    let merged: ProcessHeatingRouteData = {};
    while (snapshot) {
      merged = { ...merged, ...snapshot.data };
      snapshot = snapshot.firstChild;
    }
    return merged;
  }

  private readonly routeData: Signal<ProcessHeatingRouteData> = toSignal(
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(() => this.getActiveRouteData()),
      startWith(this.getActiveRouteData())
    ),
    { initialValue: {} }
  );

  readonly mainView: Signal<string> = computed(() => this.routeData().mainView ?? '');
  readonly childView: Signal<string> = computed(() => this.routeData().childView ?? '');
  readonly lossSubView: Signal<string> = computed(() => this.routeData().lossSubView ?? '');
  readonly currentStepIndex: Signal<number> = computed(() => this.routeData().stepIndex ?? -1);

  readonly canContinue: Signal<boolean> = computed(() => {
    const nextIndex = this.findNextVisibleStep(this.currentStepIndex() + 1, 'forward');
    return nextIndex !== -1 && this.canVisitView(this.STEPPED_ROUTES[nextIndex].view);
  });
  readonly canGoBack: Signal<boolean> = computed(() =>
    this.findNextVisibleStep(this.currentStepIndex() - 1, 'back') !== -1
  );

  /** Heat Balance and Energy Validation render their own results panel beside their sub-tab row. */
  readonly showResultsPanel: Signal<boolean> = computed(() =>
    this.childView() !== ROUTE_TOKENS.heatBalance && !this.isEnergyValidationView()
  );

  readonly isEnergyValidationView: Signal<boolean> = computed(() =>
    ENERGY_VALIDATION_VIEWS.has(this.childView())
  );

  /** The Auxiliary Equipment baseline step, or its Expert View tab. */
  readonly isAuxiliaryEquipmentView: Signal<boolean> = computed(() =>
    this.childView() === BaselineView.AUXILIARY_EQUIPMENT
    || (this.childView() === AssessmentView.EXPERT_VIEW && this.selectedExpertViewTab() === AUXILIARY_EQUIPMENT_VIEW)
  );

  private get assessmentId(): string {
    let snapshot = this.router.routerState.snapshot.root;
    while (snapshot) {
      if (snapshot.params['assessmentId']) return snapshot.params['assessmentId'];
      snapshot = snapshot.firstChild;
    }
    return '';
  }

  private buildUrl(path: string): string {
    return `/process-heating/${this.assessmentId}/${path}`;
  }

  private isTabVisibleForHeatingEquipmentConfiguration(view: string): boolean {
    return isViewVisibleForConfiguration(view, this.heatingSystemConfigurationSignal());
  }

  private findNextVisibleStep(startIndex: number, direction: 'forward' | 'back'): number {
    const step = direction === 'forward' ? 1 : -1;
    let i = startIndex;
    while (i >= 0 && i < this.STEPPED_ROUTES.length) {
      if (this.isTabVisibleForHeatingEquipmentConfiguration(this.STEPPED_ROUTES[i].view)) {
        return i;
      }
      i += step;
    }
    return -1;
  }

  continue(): void {
    if (!this.canContinue()) return;
    const nextIndex = this.findNextVisibleStep(this.currentStepIndex() + 1, 'forward');
    this.router.navigateByUrl(this.buildUrl(this.STEPPED_ROUTES[nextIndex].path));
  }

  back(): void {
    const prevIndex = this.findNextVisibleStep(this.currentStepIndex() - 1, 'back');
    if (prevIndex !== -1) {
      this.router.navigateByUrl(this.buildUrl(this.STEPPED_ROUTES[prevIndex].path));
    }
  }

  /** Marks the Baseline, Energy Validation and Heat Balance tabs with invalid inputs; only Energy Validation's don't block Assessment and Report. */
  isViewInvalid(view: string): boolean {
    switch (view) {
      case BaselineView.ASSESSMENT_SETTINGS:
        return !this.isAssessmentSettingsValidSignal();
      case BaselineView.HEAT_BALANCE:
        return !this.isHeatBalanceValidSignal();
      case BaselineView.ENERGY_VALIDATION:
        return !this.validityService.isMeteredEnergyValid() || !this.validityService.isDesignedEnergyValid();
      case EnergyValidationView.METERED_ENERGY:
        return !this.validityService.isMeteredEnergyValid();
      case EnergyValidationView.DESIGNED_ENERGY:
        return !this.validityService.isDesignedEnergyValid();
      default:
        return !this.validityService.isStepValid('baseline', view);
    }
  }

  /**
   * @param view heat balance step
   * @param scenario 'baseline' or a modification id
   * @returns how many entries the scenario's step holds; undefined for a step that doesn't hold entries
   */
  lossCount(view: string, scenario: AssessmentScenario = 'baseline'): number | undefined {
    if (view === LossView.HEAT_SYSTEM_EFFICIENCY) {
      return this.processHeatingAssessmentService.scenarioPhastSignal(scenario)?.systemEfficiency ? 1 : 0;
    }
    if (view === AUXILIARY_EQUIPMENT_VIEW) {
      return this.processHeatingAssessmentService.scenarioPhastSignal(scenario)?.auxiliaryEquipment?.length ?? 0;
    }
    const lossKey = LOSS_VIEW_KEYS[view];
    return lossKey ? this.processHeatingAssessmentService.lossSignal(scenario, lossKey)?.length ?? 0 : undefined;
  }

  /** Assessment, Diagram, Report and Sankey need valid baseline inputs, since they present results built from them. */
  canVisitView(view: string): boolean {
    if (!this.isTabVisibleForHeatingEquipmentConfiguration(view)) return false;
    return !this.REQUIRES_VALID_BASELINE_VIEWS.has(view) || (this.isAssessmentSettingsValidSignal() && this.isHeatBalanceValidSignal());
  }
}
