import { NO_ERRORS_SCHEMA, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalDialogService } from '../../shared/modal-dialog.service';
import { ProcessHeatingModification } from '../models/modification';
import { Settings } from '../../shared/models/settings';
import { FUEL_SWITCHING_VIEW, FUEL_SWITCHING_VIEW_LINK, HEAT_BALANCE_VIEW_LINKS, HeatingEquipmentConfiguration, LossView, ProcessHeatingView, ViewLink } from '../models/views';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { deriveHeatingEquipmentConfiguration } from '../services/scenario-settings.util';
import { ModificationService } from '../services/modification.service';
import { ProcessHeatingUiService } from '../services/process-heating-ui.service';
import { EnergySourceNotice, ExpertViewTabStateService } from '../services/expert-view-tab-state.service';
import { ProcessHeatingValidityService } from '../services/process-heating-validity.service';
import { LossTabBadgeComponent } from '../heat-balance/loss-tab-badge/loss-tab-badge.component';
import { ExpertViewComponent } from './expert-view.component';

const EXPERT_VIEW_TABS: ViewLink[] = HEAT_BALANCE_VIEW_LINKS.filter(link =>
  link.view === LossView.CHARGE_MATERIAL || link.view === LossView.WALL_LOSSES || link.view === LossView.EXTENDED_SURFACE
    || link.view === LossView.ENERGY_INPUT_EXHAUST_GAS
    || link.view === LossView.ENERGY_INPUT || link.view === LossView.EXHAUST_GAS || link.view === LossView.SLAG
    || link.view === LossView.HEAT_SYSTEM_EFFICIENCY
);

const FUEL_SETTINGS = { energySourceType: 'Fuel', furnaceType: null } as Settings;
const EAF_SETTINGS = { energySourceType: 'Electricity', furnaceType: 'Electric Arc Furnace (EAF)' } as Settings;
const ELECTRO_STANDARD_SETTINGS = { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' } as Settings;
const STEAM_SETTINGS = { energySourceType: 'Steam', furnaceType: null } as Settings;

class FakeProcessHeatingAssessmentService {
  readonly settings = signal<Record<string, Settings>>({});

  scenarioSettings(scenario: string): Settings {
    return this.settings()[scenario] ?? FUEL_SETTINGS;
  }

  scenarioConfiguration(scenario: string): HeatingEquipmentConfiguration {
    return deriveHeatingEquipmentConfiguration(this.scenarioSettings(scenario));
  }
}

class FakeModificationService {
  readonly selectedModification: WritableSignal<ProcessHeatingModification | undefined> =
    signal<ProcessHeatingModification | undefined>({ id: 'mod-1', scenarioOverrides: { name: 'Scenario 1' } });
  readonly modifications = signal<ProcessHeatingModification[]>([]);
}

class FakeProcessHeatingUiService {
  readonly counts = signal<Record<string, Partial<Record<string, number>>>>({});

  lossCount(view: string, scenario = 'baseline'): number | undefined {
    return this.counts()[scenario]?.[view] ?? 0;
  }

  readonly expertViewSplitPercent = signal<number | undefined>(undefined);

  setExpertViewSplitPercent(percent: number): void {
    this.expertViewSplitPercent.set(percent);
  }
}

class FakeExpertViewTabStateService {
  readonly visibleExpertViewTabs = signal<ViewLink[]>(EXPERT_VIEW_TABS);
  readonly selectedExpertViewTab: WritableSignal<ProcessHeatingView | undefined> = signal<ProcessHeatingView | undefined>(LossView.CHARGE_MATERIAL);

  selectExpertViewTab(view: ProcessHeatingView): void {
    this.selectedExpertViewTab.set(view);
  }

  readonly tabsToVisit = signal<Record<string, string[]>>({});

  isTabToVisit(modificationId: string, view: string): boolean {
    return !!this.tabsToVisit()[modificationId]?.includes(view);
  }

  markShownTabVisited(): void {}

  readonly energySourceNotice = signal<EnergySourceNotice | undefined>(undefined);

  isEnergySourceNoticeShown(scenario: string, view: ProcessHeatingView): boolean {
    const notice = this.energySourceNotice();
    return notice?.modificationId === scenario && notice.view === view;
  }
}

class FakeValidityService {
  readonly invalidSteps = signal<Record<string, string[]>>({});

  isStepValid(scenario: string, view: string): boolean {
    return !this.invalidSteps()[scenario]?.includes(view);
  }
}

describe('ExpertViewComponent', () => {
  let fixture: ComponentFixture<ExpertViewComponent>;
  let modificationService: FakeModificationService;
  let uiService: FakeProcessHeatingUiService;
  let tabStateService: FakeExpertViewTabStateService;
  let validityService: FakeValidityService;
  let assessmentService: FakeProcessHeatingAssessmentService;

  function useSettings(baseline: Settings, modification: Settings = baseline): void {
    assessmentService.settings.set({ baseline, 'mod-1': modification });
  }

  const badges = (): { label: string; badge: string; isValid: boolean }[] =>
    query('.tabs li .badge').map(badge => ({
      label: badge.closest('a').firstChild.textContent.trim(),
      badge: badge.textContent.trim(),
      isValid: badge.classList.contains('success'),
    }));

  function query(selector: string): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll(selector));
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [ExpertViewComponent, LossTabBadgeComponent],
      providers: [
        { provide: ModificationService, useClass: FakeModificationService },
        { provide: ProcessHeatingUiService, useClass: FakeProcessHeatingUiService },
        { provide: ExpertViewTabStateService, useClass: FakeExpertViewTabStateService },
        { provide: ProcessHeatingValidityService, useClass: FakeValidityService },
        { provide: ProcessHeatingAssessmentService, useClass: FakeProcessHeatingAssessmentService },
        { provide: ModalDialogService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });

    modificationService = TestBed.inject(ModificationService) as unknown as FakeModificationService;
    uiService = TestBed.inject(ProcessHeatingUiService) as unknown as FakeProcessHeatingUiService;
    tabStateService = TestBed.inject(ExpertViewTabStateService) as unknown as FakeExpertViewTabStateService;
    validityService = TestBed.inject(ProcessHeatingValidityService) as unknown as FakeValidityService;
    assessmentService = TestBed.inject(ProcessHeatingAssessmentService) as unknown as FakeProcessHeatingAssessmentService;
    fixture = TestBed.createComponent(ExpertViewComponent);
    fixture.detectChanges();
  });

  it('renders one tab per built loss type', () => {
    expect(query('.tabs li').map(tab => tab.textContent.trim())).toEqual(['Charge Material', 'Wall Losses', 'Extended Surface', 'Energy Input Exhaust Gas', 'Energy Input', 'Exhaust Gas', 'Slag', 'Heat System Efficiency']);
  });

  it('shows charge material in both panels by default', () => {
    expect(query('app-charge-material').length).toBe(2);
    expect(query('app-wall-losses').length).toBe(0);
    expect(query('.tabs li.active')[0].textContent.trim()).toBe('Charge Material');
  });

  it('switches both panels to the selected tab, passing baseline and the modification id', () => {
    query('.tabs li')[1].click();
    fixture.detectChanges();

    const panels = query('app-wall-losses') as (HTMLElement & { scenario: string })[];
    expect(query('app-charge-material').length).toBe(0);
    expect(panels.map(panel => panel.scenario)).toEqual(['baseline', 'mod-1']);
    expect(query('.tabs li.active')[0].textContent.trim()).toBe('Wall Losses');
  });

  it('shows Operations in both panels with baseline and the modification id', () => {
    tabStateService.selectExpertViewTab(LossView.OPERATIONS);
    fixture.detectChanges();

    const panels = query('app-process-heating-operations') as (HTMLElement & { scenario: string })[];
    expect(query('app-charge-material').length).toBe(0);
    expect(panels.map(panel => panel.scenario)).toEqual(['baseline', 'mod-1']);
  });

  it('switches both panels to Energy Input Exhaust Gas with baseline and the modification id', () => {
    useSettings(ELECTRO_STANDARD_SETTINGS);
    query('.tabs li')[3].click();
    fixture.detectChanges();

    const panels = query('app-energy-input-exhaust-gas') as (HTMLElement & { scenario: string })[];
    expect(query('app-charge-material').length).toBe(0);
    expect(panels.map(panel => panel.scenario)).toEqual(['baseline', 'mod-1']);
    expect(query('.tabs li.active')[0].textContent.trim()).toBe('Energy Input Exhaust Gas');
  });

  const eafAndEfficiencyTabs: { index: number; selector: string; label: string; settings: Settings }[] = [
    { index: 4, selector: 'app-energy-input', label: 'Energy Input', settings: EAF_SETTINGS },
    { index: 5, selector: 'app-exhaust-gas', label: 'Exhaust Gas', settings: EAF_SETTINGS },
    { index: 6, selector: 'app-slag', label: 'Slag', settings: EAF_SETTINGS },
    { index: 7, selector: 'app-heat-system-efficiency', label: 'Heat System Efficiency', settings: STEAM_SETTINGS },
  ];

  for (const { index, selector, label, settings } of eafAndEfficiencyTabs) {
    it(`switches both panels to ${label} with baseline and the modification id`, () => {
      useSettings(settings);
      query('.tabs li')[index].click();
      fixture.detectChanges();

      const panels = query(selector) as (HTMLElement & { scenario: string })[];
      expect(panels.map(panel => panel.scenario)).toEqual(['baseline', 'mod-1']);
      expect(query('.tabs li.active')[0].textContent.trim()).toBe(label);
    });
  }

  it('shows the modification\'s entry count on each tab, green while both scenarios are valid', () => {
    uiService.counts.set({
      baseline: { [LossView.WALL_LOSSES]: 1 },
      'mod-1': { [LossView.CHARGE_MATERIAL]: 2, [LossView.WALL_LOSSES]: 3 },
    });
    fixture.detectChanges();

    expect(badges()).toEqual([
      { label: 'Charge Material', badge: '2', isValid: true },
      { label: 'Wall Losses', badge: '3', isValid: true },
    ]);
  });

  it('turns a tab red when only the baseline step is invalid', () => {
    uiService.counts.set({ 'mod-1': { [LossView.WALL_LOSSES]: 3 } });
    validityService.invalidSteps.set({ baseline: [LossView.WALL_LOSSES] });
    fixture.detectChanges();

    expect(badges()).toEqual([{ label: 'Wall Losses', badge: '3', isValid: false }]);
  });

  it('turns a tab red when only the modification step is invalid', () => {
    useSettings(EAF_SETTINGS);
    uiService.counts.set({ 'mod-1': { [LossView.SLAG]: 1 } });
    validityService.invalidSteps.set({ 'mod-1': [LossView.SLAG] });
    fixture.detectChanges();

    expect(badges()).toEqual([{ label: 'Slag', badge: '1', isValid: false }]);
  });

  it('gives only the invalid tabs an accessible name and tooltip stating why they are marked', () => {
    validityService.invalidSteps.set({ 'mod-1': [LossView.WALL_LOSSES] });
    fixture.detectChanges();

    const links = query('.tabs li > a');
    expect(links[1].getAttribute('aria-label')).toBe('Wall Losses, has invalid inputs');
    expect(links[1].getAttribute('title')).toBe('Wall Losses, has invalid inputs');
    expect(links[0].hasAttribute('aria-label')).toBeFalse();
  });

  it('shows no tabs when there is no modification', () => {
    modificationService.selectedModification.set(undefined);
    fixture.detectChanges();

    expect(query('.tabs').length).toBe(0);
  });

  it('shows Fuel Switching in both panels with baseline and the modification id', () => {
    tabStateService.visibleExpertViewTabs.set([FUEL_SWITCHING_VIEW_LINK, ...EXPERT_VIEW_TABS]);
    tabStateService.selectExpertViewTab(FUEL_SWITCHING_VIEW);
    fixture.detectChanges();

    const panels = query('app-fuel-switching') as (HTMLElement & { scenario: string })[];
    expect(panels.map(panel => panel.scenario)).toEqual(['baseline', 'mod-1']);
  });

  it("replaces the modification's Fuel Switching form with a Not Applicable note on an Electric Arc Furnace baseline", () => {
    useSettings(EAF_SETTINGS);
    tabStateService.visibleExpertViewTabs.set([FUEL_SWITCHING_VIEW_LINK, ...EXPERT_VIEW_TABS]);
    tabStateService.selectExpertViewTab(FUEL_SWITCHING_VIEW);
    fixture.detectChanges();

    expect(query('.not-applicable .not-applicable-message').map(block => block.textContent.trim()))
      .toEqual(["Scenario 1 uses Electrotechnology (Electric Arc Furnace (EAF)), which can't switch energy source."]);
    expect((query('app-fuel-switching') as (HTMLElement & { scenario: string })[]).map(panel => panel.scenario)).toEqual(['baseline']);
  });

  describe('when the baseline and modification use different energy sources', () => {
    it("explains why a tab doesn't apply to the baseline and shows the modification's form", () => {
      useSettings(FUEL_SETTINGS, EAF_SETTINGS);
      tabStateService.selectExpertViewTab(LossView.ENERGY_INPUT);
      fixture.detectChanges();

      expect(query('.not-applicable .not-applicable-message').map(block => block.textContent.trim()))
        .toEqual(['Baseline uses Fuel-fired, which does not use Energy Input.']);
      expect((query('app-energy-input') as (HTMLElement & { scenario: string })[]).map(panel => panel.scenario)).toEqual(['mod-1']);
    });

    it("explains why a tab doesn't apply to the modification, naming it", () => {
      useSettings(EAF_SETTINGS, FUEL_SETTINGS);
      tabStateService.selectExpertViewTab(LossView.SLAG);
      fixture.detectChanges();

      expect(query('.not-applicable .not-applicable-message').map(block => block.textContent.trim()))
        .toEqual(['Scenario 1 uses Fuel-fired, which does not use Slag.']);
      expect((query('app-slag') as (HTMLElement & { scenario: string })[]).map(panel => panel.scenario)).toEqual(['baseline']);
    });

    it("counts the baseline's entries on a tab that doesn't apply to the modification", () => {
      useSettings(EAF_SETTINGS, FUEL_SETTINGS);
      uiService.counts.set({ baseline: { [LossView.SLAG]: 2 }, 'mod-1': { [LossView.SLAG]: 5 } });
      fixture.detectChanges();

      expect(badges()).toEqual([{ label: 'Slag', badge: '2', isValid: true }]);
    });

    it("counts the modification's entries on a tab that doesn't apply to the baseline", () => {
      useSettings(FUEL_SETTINGS, EAF_SETTINGS);
      uiService.counts.set({ baseline: { [LossView.SLAG]: 2 }, 'mod-1': { [LossView.SLAG]: 5 } });
      fixture.detectChanges();

      expect(badges()).toEqual([{ label: 'Slag', badge: '5', isValid: true }]);
    });
  });

  it('counts the tab it shows on opening as visited', () => {
    const markShown = spyOn(tabStateService, 'markShownTabVisited');

    TestBed.createComponent(ExpertViewComponent);

    expect(markShown).toHaveBeenCalled();
  });

  it('clicking a tab selects it through the tab state service, which counts it as visited', () => {
    const select = spyOn(tabStateService, 'selectExpertViewTab').and.callThrough();

    query('.tabs li')[1].click();

    expect(select).toHaveBeenCalledWith(LossView.WALL_LOSSES);
  });

  describe('tabs to visit after an energy source change', () => {
    beforeEach(() => {
      tabStateService.tabsToVisit.set({ 'mod-1': [LossView.WALL_LOSSES, LossView.EXTENDED_SURFACE] });
      fixture.detectChanges();
    });

    it('marks each tab still to visit with an orange badge and says why', () => {
      const marked = query('.tabs li .badge.input-error').map(badge => badge.closest('a').firstChild.textContent.trim());
      expect(marked).toEqual(['Wall Losses', 'Extended Surface']);
      expect(query('.tabs li > a')[1].getAttribute('title')).toBe('Wall Losses, review the changes made to this tab');
    });

    it('keeps an invalid tab orange until it is visited', () => {
      validityService.invalidSteps.set({ 'mod-1': [LossView.EXTENDED_SURFACE] });
      fixture.detectChanges();

      const extendedSurface = query('.tabs li > a')[2];
      expect(extendedSurface.getAttribute('title')).toBe('Extended Surface, review the changes made to this tab');
      expect(extendedSurface.querySelector('.badge').classList).toContain('input-error');
    });

    it('turns an invalid tab red once it is visited', () => {
      validityService.invalidSteps.set({ 'mod-1': [LossView.EXTENDED_SURFACE] });
      tabStateService.tabsToVisit.set({ 'mod-1': [LossView.WALL_LOSSES] });
      fixture.detectChanges();

      const extendedSurface = query('.tabs li > a')[2];
      expect(extendedSurface.getAttribute('title')).toBe('Extended Surface, has invalid inputs');
      expect(extendedSurface.querySelector('.badge').classList).toContain('missing-data');
    });
  });

  describe('energy source notice', () => {
    const notices = (): string[] => query('.energy-source-notice').map(notice => notice.textContent.trim());

    beforeEach(() => {
      useSettings(FUEL_SETTINGS, ELECTRO_STANDARD_SETTINGS);
      tabStateService.selectExpertViewTab(LossView.ENERGY_INPUT_EXHAUST_GAS);
    });

    it("explains the added tab at the top of the modification's panel only", () => {
      tabStateService.energySourceNotice.set({ modificationId: 'mod-1', view: LossView.ENERGY_INPUT_EXHAUST_GAS });
      fixture.detectChanges();

      expect(notices()).toEqual(['Energy Input Exhaust Gas was added when Scenario 1 switched to Electrotechnology (Electrical Infrared). Check that its entries are complete.']);
      const modificationPanel = query('.expert-view-panel-content')[1];
      expect(modificationPanel.firstElementChild.querySelector('.energy-source-notice')).not.toBeNull();
    });

    it('points to the operating costs on Operations', () => {
      tabStateService.visibleExpertViewTabs.set(HEAT_BALANCE_VIEW_LINKS.filter(link => link.view === LossView.OPERATIONS));
      tabStateService.selectExpertViewTab(LossView.OPERATIONS);
      tabStateService.energySourceNotice.set({ modificationId: 'mod-1', view: LossView.OPERATIONS });
      fixture.detectChanges();

      expect(notices()).toEqual(['Scenario 1 switched to Electrotechnology (Electrical Infrared). Check the operating costs for the new energy source.']);
    });

    it('keeps the tab orange while its note is shown, even though the visit cleared its mark', () => {
      validityService.invalidSteps.set({ 'mod-1': [LossView.ENERGY_INPUT_EXHAUST_GAS] });
      tabStateService.energySourceNotice.set({ modificationId: 'mod-1', view: LossView.ENERGY_INPUT_EXHAUST_GAS });
      fixture.detectChanges();

      const tab = query('.tabs li > a').find(link => link.textContent.includes('Energy Input Exhaust Gas'));
      expect(tab.getAttribute('title')).toBe('Energy Input Exhaust Gas, review the changes made to this tab');
      expect(tab.querySelector('.badge').classList).toContain('input-error');
    });

    it('shows nothing while another tab is selected', () => {
      tabStateService.energySourceNotice.set({ modificationId: 'mod-1', view: LossView.SLAG });
      fixture.detectChanges();

      expect(notices()).toEqual([]);
    });

    it('shows nothing without a notice', () => {
      fixture.detectChanges();

      expect(notices()).toEqual([]);
    });
  });
});
