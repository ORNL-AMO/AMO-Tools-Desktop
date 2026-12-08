import { computed, inject, Injectable, linkedSignal, Signal, signal, WritableSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { ROUTE_TOKENS } from '../constants/process-heating-routes';
import { resolveSelectedModificationId } from '../models/modification';
import { Notes } from '../models/phast';
import { AssessmentView, AUXILIARY_EQUIPMENT_VIEW, BaselineView, EnergyValidationView, HEAT_BALANCE_VIEW_LINKS, HeatingEquipmentConfiguration, isViewVisibleForConfiguration, LOSS_VIEW_KEYS, LossView, MainView, ProcessHeatingView, ReportView, ViewLink } from '../models/views';
import { ProcessHeatingRouteData, STEPPED_ROUTES } from '../routing/stepped-routes';
import { ProcessHeatingAssessmentService } from './process-heating-assessment.service';
import { AssessmentScenario } from './scenario-settings.util';
import { ProcessHeatingValidityService } from './process-heating-validity.service';
export { MainView, BaselineView, EnergyValidationView, AssessmentView, ReportView, LossView, HeatingEquipmentConfiguration, ProcessHeatingView, ViewLink, MAIN_VIEW_LINKS, BASELINE_VIEW_LINKS, HEAT_BALANCE_VIEW_LINKS, REPORT_VIEW_LINKS } from '../models/views';

const ENERGY_VALIDATION_VIEWS: ReadonlySet<string> = new Set<string>(Object.values(EnergyValidationView));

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

  // Session-only, shared by every view with a results panel so it stays out of the way once put away.
  private readonly _resultsPanelCollapsed = signal(false);
  readonly resultsPanelCollapsed: Signal<boolean> = this._resultsPanelCollapsed.asReadonly();

  toggleResultsPanel(): void {
    this._resultsPanelCollapsed.update(collapsed => !collapsed);
  }

  // Session-only. Undefined keeps each view's own default split until the user drags the handle.
  private readonly _formPanelPercent = signal<number | undefined>(undefined);
  readonly formPanelPercent: Signal<number | undefined> = this._formPanelPercent.asReadonly();

  setFormPanelPercent(percent: number): void {
    this._formPanelPercent.set(percent);
  }

  /** Flex for the forms column beside the results panel, or null to keep the view's default width */
  readonly formPanelFlex: Signal<string | null> = computed(() => {
    const percent = this._formPanelPercent();
    return !this._resultsPanelCollapsed() && percent != null ? `0 0 ${percent}%` : null;
  });

  /** Flex for the results column: a narrow tab while collapsed, the rest of the row once the forms column is resized */
  readonly resultsPanelFlex: Signal<string | null> = computed(() => {
    if (this._resultsPanelCollapsed()) return '0 0 2.25rem';
    return this._formPanelPercent() != null ? '1 1 0%' : null;
  });

  private readonly _expertViewSplitPercent = signal<number | undefined>(undefined);
  /** Baseline column's width in Expert View, as a percent; undefined while the two columns split evenly */
  readonly expertViewSplitPercent: Signal<number | undefined> = this._expertViewSplitPercent.asReadonly();

  setExpertViewSplitPercent(percent: number): void {
    this._expertViewSplitPercent.set(percent);
  }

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
    const invalidSteps: string[] = [];
    if (!this.isAssessmentSettingsValidSignal()) {
      invalidSteps.push('Assessment Settings');
    }
    invalidSteps.push(...this.validityService.invalidStepLabels('baseline'));
    return invalidSteps.length ? `Fix invalid inputs in: ${invalidSteps.join(', ')}` : undefined;
  });

  // Loss tabs filtered to the active HeatingSystemConfiguration
  readonly visibleHeatBalanceTabs: Signal<ViewLink[]> = computed(() =>
    HEAT_BALANCE_VIEW_LINKS.filter(link => this.isTabVisibleForHeatingEquipmentConfiguration(link.view))
  );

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
      return this.processHeatingAssessmentService.readScenarioField(scenario, 'systemEfficiency') ? 1 : 0;
    }
    if (view === AUXILIARY_EQUIPMENT_VIEW) {
      return this.processHeatingAssessmentService.readScenarioField(scenario, 'auxiliaryEquipment')?.length ?? 0;
    }
    const lossKey = LOSS_VIEW_KEYS[view];
    return lossKey ? this.processHeatingAssessmentService.readLoss(scenario, lossKey)?.length ?? 0 : undefined;
  }

  /** Assessment, Diagram, Report and Sankey need valid baseline inputs, since they present results built from them. */
  canVisitView(view: string): boolean {
    if (!this.isTabVisibleForHeatingEquipmentConfiguration(view)) return false;
    return !this.REQUIRES_VALID_BASELINE_VIEWS.has(view) || (this.isAssessmentSettingsValidSignal() && this.isHeatBalanceValidSignal());
  }
}
