import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { WallLoss } from '../../shared/models/phast/losses/wallLoss';
import { AuxiliaryEquipmentItem } from '../../shared/models/phast/auxEquipment';
import { ROUTE_TOKENS } from '../constants/process-heating-routes';
import { Losses, PHAST } from '../models/phast';
import { AUXILIARY_EQUIPMENT_VIEW, BaselineView, FUEL_SWITCHING_VIEW, EnergyValidationView, HeatingEquipmentConfiguration, LossView, MainView, ReportView } from '../models/views';
import { STEPPED_ROUTES } from '../routing/stepped-routes';
import { ProcessHeatingAssessmentService } from './process-heating-assessment.service';
import { ProcessHeatingUiService } from './process-heating-ui.service';
import { ProcessHeatingValidityService } from './process-heating-validity.service';

const VALID_BASELINE = {
  isAssessmentSettingsValid: signal(true),
  scenarioValidity: () => ({ isValid: true }),
};

describe('ProcessHeatingUiService fuel-fired gating', () => {
  let service: ProcessHeatingUiService;
  let configuration: WritableSignal<HeatingEquipmentConfiguration>;

  beforeEach(() => {
    configuration = signal<HeatingEquipmentConfiguration>(HeatingEquipmentConfiguration.FUEL_FIRED);
    const router = {
      events: new Subject(),
      routerState: { snapshot: { root: { params: {}, data: {}, firstChild: null } } },
    };
    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingUiService,
        { provide: Router, useValue: router },
        { provide: ProcessHeatingAssessmentService, useValue: { heatingEquipmentConfiguration: configuration, processHeatingSignal: signal<PHAST>({}) } },
        { provide: STEPPED_ROUTES, useValue: [] },
        { provide: ProcessHeatingValidityService, useValue: VALID_BASELINE },
      ],
    });
    service = TestBed.inject(ProcessHeatingUiService);
  });

  const otherConfigurations = Object.values(HeatingEquipmentConfiguration)
    .filter(value => value !== HeatingEquipmentConfiguration.FUEL_FIRED);

  it('shows Flue Gas in heat balance and Expert View for fuel-fired', () => {
    expect(service.visibleHeatBalanceTabs().map(link => link.view)).toContain(LossView.FLUE_GAS);
    expect(service.visibleExpertViewTabs().map(link => link.view)).toContain(LossView.FLUE_GAS);
  });

  for (const otherConfiguration of otherConfigurations) {
    it(`hides Flue Gas for ${otherConfiguration}`, () => {
      configuration.set(otherConfiguration);

      expect(service.visibleHeatBalanceTabs().map(link => link.view)).not.toContain(LossView.FLUE_GAS);
      expect(service.visibleExpertViewTabs().map(link => link.view)).not.toContain(LossView.FLUE_GAS);
    });
  }

  for (const anyConfiguration of Object.values(HeatingEquipmentConfiguration)) {
    it(`shows Gas Leakage in heat balance and Expert View for ${anyConfiguration}`, () => {
      configuration.set(anyConfiguration);

      expect(service.visibleHeatBalanceTabs().map(link => link.view)).toContain(LossView.GAS_LEAKAGE);
      expect(service.visibleExpertViewTabs().map(link => link.view)).toContain(LossView.GAS_LEAKAGE);
    });
  }

  it('uses the same route tokens the gating set is keyed on', () => {
    expect(LossView.FLUE_GAS).toBe(ROUTE_TOKENS.flueGas);
    expect(LossView.GAS_LEAKAGE).toBe(ROUTE_TOKENS.gasLeakage);
  });
});

describe('ProcessHeatingUiService electrotechnology-standard gating', () => {
  let service: ProcessHeatingUiService;
  let configuration: WritableSignal<HeatingEquipmentConfiguration>;

  beforeEach(() => {
    configuration = signal<HeatingEquipmentConfiguration>(HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_STANDARD);
    const router = {
      events: new Subject(),
      routerState: { snapshot: { root: { params: {}, data: {}, firstChild: null } } },
    };
    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingUiService,
        { provide: Router, useValue: router },
        { provide: ProcessHeatingAssessmentService, useValue: { heatingEquipmentConfiguration: configuration, processHeatingSignal: signal<PHAST>({}) } },
        { provide: STEPPED_ROUTES, useValue: [] },
        { provide: ProcessHeatingValidityService, useValue: VALID_BASELINE },
      ],
    });
    service = TestBed.inject(ProcessHeatingUiService);
  });

  const electroStandardViews = [LossView.ENERGY_INPUT_EXHAUST_GAS];
  const hiddenConfigurations = [
    HeatingEquipmentConfiguration.FUEL_FIRED,
    HeatingEquipmentConfiguration.STEAM,
    HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_EAF,
    HeatingEquipmentConfiguration.CUSTOM_ELECTROTECHNOLOGY,
  ];

  it('covers every configuration other than electrotechnology-standard', () => {
    const expected = Object.values(HeatingEquipmentConfiguration)
      .filter(value => value !== HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_STANDARD);

    expect(hiddenConfigurations.slice().sort()).toEqual(expected.slice().sort());
  });

  it('shows Energy Input Exhaust Gas in heat balance and Expert View for electrotechnology-standard', () => {
    const heatBalance = service.visibleHeatBalanceTabs().map(link => link.view);
    const expertView = service.visibleExpertViewTabs().map(link => link.view);

    for (const view of electroStandardViews) {
      expect(heatBalance).toContain(view);
      expect(expertView).toContain(view);
    }
  });

  for (const hiddenConfiguration of hiddenConfigurations) {
    it(`hides Energy Input Exhaust Gas for ${hiddenConfiguration}`, () => {
      configuration.set(hiddenConfiguration);

      const heatBalance = service.visibleHeatBalanceTabs().map(link => link.view);
      const expertView = service.visibleExpertViewTabs().map(link => link.view);

      for (const view of electroStandardViews) {
        expect(heatBalance).not.toContain(view);
        expect(expertView).not.toContain(view);
      }
    });
  }

  it('uses the same route tokens the gating set is keyed on', () => {
    expect(LossView.ENERGY_INPUT_EXHAUST_GAS).toBe(ROUTE_TOKENS.energyInputExhaustGas);
  });
});

describe('ProcessHeatingUiService EAF and heat system efficiency gating', () => {
  let service: ProcessHeatingUiService;
  let configuration: WritableSignal<HeatingEquipmentConfiguration>;

  beforeEach(() => {
    configuration = signal<HeatingEquipmentConfiguration>(HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_EAF);
    const router = {
      events: new Subject(),
      routerState: { snapshot: { root: { params: {}, data: {}, firstChild: null } } },
    };
    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingUiService,
        { provide: Router, useValue: router },
        { provide: ProcessHeatingAssessmentService, useValue: { heatingEquipmentConfiguration: configuration, processHeatingSignal: signal<PHAST>({}) } },
        { provide: STEPPED_ROUTES, useValue: [] },
        { provide: ProcessHeatingValidityService, useValue: VALID_BASELINE },
      ],
    });
    service = TestBed.inject(ProcessHeatingUiService);
  });

  const eafViews = [LossView.ENERGY_INPUT, LossView.EXHAUST_GAS, LossView.SLAG];
  const steamCustomViews = [LossView.HEAT_SYSTEM_EFFICIENCY];

  function visibleViews(): { heatBalance: unknown[]; expertView: unknown[] } {
    return {
      heatBalance: service.visibleHeatBalanceTabs().map(link => link.view),
      expertView: service.visibleExpertViewTabs().map(link => link.view),
    };
  }

  for (const config of Object.values(HeatingEquipmentConfiguration)) {
    it(`shows EAF forms only and Heat System Efficiency only per gating for ${config}`, () => {
      configuration.set(config);
      const { heatBalance, expertView } = visibleViews();
      const eafVisible = config === HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_EAF;
      const steamCustomVisible = config === HeatingEquipmentConfiguration.STEAM || config === HeatingEquipmentConfiguration.CUSTOM_ELECTROTECHNOLOGY;

      for (const view of eafViews) {
        expect(heatBalance.includes(view)).toBe(eafVisible);
        expect(expertView.includes(view)).toBe(eafVisible);
      }
      for (const view of steamCustomViews) {
        expect(heatBalance.includes(view)).toBe(steamCustomVisible);
        expect(expertView.includes(view)).toBe(steamCustomVisible);
      }
    });
  }

  it('uses the same route tokens the gating sets are keyed on', () => {
    expect(LossView.ENERGY_INPUT).toBe(ROUTE_TOKENS.energyInput);
    expect(LossView.EXHAUST_GAS).toBe(ROUTE_TOKENS.exhaustGas);
    expect(LossView.SLAG).toBe(ROUTE_TOKENS.slag);
    expect(LossView.HEAT_SYSTEM_EFFICIENCY).toBe(ROUTE_TOKENS.heatSystemEfficiency);
  });
});

describe('ProcessHeatingUiService validity gating', () => {
  const STEPS = [
    { view: EnergyValidationView.METERED_ENERGY, path: 'baseline/energy-validation/metered-energy' },
    { view: MainView.ASSESSMENT, path: 'assessment' },
    { view: MainView.REPORT, path: 'report' },
  ];
  let service: ProcessHeatingUiService;
  let router: { events: Subject<unknown>; routerState: unknown; navigateByUrl: jasmine.Spy };
  let routeData: { stepIndex: number };
  let settingsValid: WritableSignal<boolean>;
  let baselineValid: WritableSignal<boolean>;
  let invalidBaselineSteps: WritableSignal<string[]>;
  let meteredEnergyValid: WritableSignal<boolean>;
  let designedEnergyValid: WritableSignal<boolean>;

  beforeEach(() => {
    meteredEnergyValid = signal(true);
    designedEnergyValid = signal(true);
    settingsValid = signal(true);
    baselineValid = signal(true);
    invalidBaselineSteps = signal<string[]>([]);
    routeData = { stepIndex: 0 };
    router = {
      events: new Subject(),
      routerState: { snapshot: { root: { params: { assessmentId: '7' }, data: routeData, firstChild: null } } },
      navigateByUrl: jasmine.createSpy('navigateByUrl'),
    };
    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingUiService,
        { provide: Router, useValue: router },
        { provide: ProcessHeatingAssessmentService, useValue: { heatingEquipmentConfiguration: signal(HeatingEquipmentConfiguration.FUEL_FIRED) } },
        { provide: STEPPED_ROUTES, useValue: STEPS },
        {
          provide: ProcessHeatingValidityService,
          useValue: {
            isAssessmentSettingsValid: settingsValid,
            scenarioValidity: () => ({ isValid: baselineValid() }),
            isStepValid: (scenario: string, view: string) => scenario !== 'baseline' || !invalidBaselineSteps().includes(view),
            invalidStepLabels: () => invalidBaselineSteps(),
            isMeteredEnergyValid: meteredEnergyValid,
            isDesignedEnergyValid: designedEnergyValid,
          },
        },
      ],
    });
    service = TestBed.inject(ProcessHeatingUiService);
  });

  it('marks Energy Validation and its Metered sub-tab for invalid metered inputs without blocking Assessment', () => {
    meteredEnergyValid.set(false);

    expect(service.isViewInvalid(BaselineView.ENERGY_VALIDATION)).toBeTrue();
    expect(service.isViewInvalid(EnergyValidationView.METERED_ENERGY)).toBeTrue();
    expect(service.canVisitView(MainView.ASSESSMENT)).toBeTrue();
    expect(service.blockedReason()).toBeUndefined();
  });

  it('marks Energy Validation and only its Designed sub-tab for invalid designed inputs', () => {
    designedEnergyValid.set(false);

    expect(service.isViewInvalid(BaselineView.ENERGY_VALIDATION)).toBeTrue();
    expect(service.isViewInvalid(EnergyValidationView.DESIGNED_ENERGY)).toBeTrue();
    expect(service.isViewInvalid(EnergyValidationView.METERED_ENERGY)).toBeFalse();
  });

  it('explains nothing while the settings and baseline are valid', () => {
    expect(service.blockedReason()).toBeUndefined();
  });

  it('names the invalid settings step in the blocked reason', () => {
    settingsValid.set(false);
    expect(service.blockedReason()).toBe('Fix invalid inputs in: Assessment Settings');
  });

  it('names the invalid baseline steps in the blocked reason', () => {
    invalidBaselineSteps.set(['Wall', 'Cooling']);
    expect(service.blockedReason()).toBe('Fix invalid inputs in: Wall, Cooling');
  });

  it('lists the settings step before the invalid baseline steps', () => {
    settingsValid.set(false);
    invalidBaselineSteps.set(['Wall']);
    expect(service.blockedReason()).toBe('Fix invalid inputs in: Assessment Settings, Wall');
  });

  it('returns the explore notes key only for the modification it was set on', () => {
    service.activeModificationIdSignal.set('mod1');
    service.setExploreNotesKey('wallNotes');
    expect(service.exploreNotesKey()).toBe('wallNotes');

    service.activeModificationIdSignal.set('mod2');
    expect(service.exploreNotesKey()).toBeUndefined();

    service.activeModificationIdSignal.set('mod1');
    expect(service.exploreNotesKey()).toBe('wallNotes');
  });

  it('exposes the validity of the settings and the baseline heat balance', () => {
    expect(service.isAssessmentSettingsValidSignal()).toBeTrue();
    expect(service.isHeatBalanceValidSignal()).toBeTrue();

    settingsValid.set(false);
    baselineValid.set(false);

    expect(service.isAssessmentSettingsValidSignal()).toBeFalse();
    expect(service.isHeatBalanceValidSignal()).toBeFalse();
  });

  it('allows Assessment, Diagram, Report and Sankey when settings and baseline are valid', () => {
    expect(service.canVisitView(MainView.ASSESSMENT)).toBeTrue();
    expect(service.canVisitView(MainView.REPORT)).toBeTrue();
    expect(service.canVisitView(MainView.DIAGRAM)).toBeTrue();
    expect(service.canVisitView(MainView.SANKEY)).toBeTrue();
  });

  for (const [name, invalidate] of [
    ['the settings are', () => settingsValid.set(false)],
    ['the baseline heat balance is', () => baselineValid.set(false)],
  ] as const) {
    it(`blocks Assessment, Diagram, Report and Sankey views while ${name} invalid`, () => {
      invalidate();

      expect(service.canVisitView(MainView.ASSESSMENT)).toBeFalse();
      expect(service.canVisitView(MainView.REPORT)).toBeFalse();
      expect(service.canVisitView(MainView.DIAGRAM)).toBeFalse();
      expect(service.canVisitView(MainView.SANKEY)).toBeFalse();
      expect(service.canVisitView(ReportView.EXECUTIVE_SUMMARY)).toBeFalse();
    });

    it(`keeps Baseline views reachable while ${name} invalid`, () => {
      invalidate();

      expect(service.canVisitView(MainView.BASELINE)).toBeTrue();
      expect(service.canVisitView(LossView.WALL_LOSSES)).toBeTrue();
    });

    it(`stops Continue at the end of Baseline while ${name} invalid`, () => {
      invalidate();

      expect(service.canContinue()).toBeFalse();
      service.continue();
      expect(router.navigateByUrl).not.toHaveBeenCalled();
    });
  }

  it('marks no tab invalid when settings and baseline are valid', () => {
    expect(service.isViewInvalid(BaselineView.ASSESSMENT_SETTINGS)).toBeFalse();
    expect(service.isViewInvalid(BaselineView.HEAT_BALANCE)).toBeFalse();
    expect(service.isViewInvalid(LossView.WALL_LOSSES)).toBeFalse();
  });

  it('marks the Assessment Settings tab invalid when the settings are', () => {
    settingsValid.set(false);

    expect(service.isViewInvalid(BaselineView.ASSESSMENT_SETTINGS)).toBeTrue();
    expect(service.isViewInvalid(BaselineView.HEAT_BALANCE)).toBeFalse();
  });

  it('marks the Heat Balance tab and only the failing loss tab invalid when a baseline step is', () => {
    baselineValid.set(false);
    invalidBaselineSteps.set([LossView.WALL_LOSSES]);

    expect(service.isViewInvalid(BaselineView.HEAT_BALANCE)).toBeTrue();
    expect(service.isViewInvalid(LossView.WALL_LOSSES)).toBeTrue();
    expect(service.isViewInvalid(LossView.FIXTURE)).toBeFalse();
    expect(service.isViewInvalid(BaselineView.ASSESSMENT_SETTINGS)).toBeFalse();
  });

  it('continues from the end of Baseline to Assessment when valid', () => {
    expect(service.canContinue()).toBeTrue();

    service.continue();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/process-heating/7/assessment');
  });
});

describe('ProcessHeatingUiService loss counts', () => {
  let service: ProcessHeatingUiService;
  let baseline: WritableSignal<PHAST>;
  let modification: WritableSignal<PHAST>;
  const scenarioPhast = (scenario: string): PHAST => scenario === 'baseline' ? baseline() : modification();

  beforeEach(() => {
    baseline = signal<PHAST>({ losses: { wallLosses: [{}, {}] as WallLoss[] }, systemEfficiency: 80 });
    modification = signal<PHAST>({ losses: { wallLosses: [{}, {}, {}] as WallLoss[] } });
    const router = {
      events: new Subject(),
      routerState: { snapshot: { root: { params: {}, data: {}, firstChild: null } } },
    };
    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingUiService,
        { provide: Router, useValue: router },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            heatingEquipmentConfiguration: signal(HeatingEquipmentConfiguration.FUEL_FIRED),
            processHeatingSignal: signal<PHAST>({}),
            scenarioPhastSignal: scenarioPhast,
            lossSignal: (scenario: string, lossKey: keyof Losses) => scenarioPhast(scenario).losses?.[lossKey],
          },
        },
        { provide: STEPPED_ROUTES, useValue: [] },
        { provide: ProcessHeatingValidityService, useValue: VALID_BASELINE },
      ],
    });
    service = TestBed.inject(ProcessHeatingUiService);
  });

  it('counts the baseline entries a loss step holds', () => {
    expect(service.lossCount(LossView.WALL_LOSSES)).toBe(2);
    expect(service.lossCount(LossView.FIXTURE)).toBe(0);
  });

  it('counts a set system efficiency as one entry', () => {
    expect(service.lossCount(LossView.HEAT_SYSTEM_EFFICIENCY)).toBe(1);

    baseline.set({ losses: {} });

    expect(service.lossCount(LossView.HEAT_SYSTEM_EFFICIENCY)).toBe(0);
  });

  it('has no count for Operations, which holds no entries', () => {
    expect(service.lossCount(LossView.OPERATIONS)).toBeUndefined();
  });

  it('counts the entries of the given modification', () => {
    expect(service.lossCount(LossView.WALL_LOSSES, 'mod-1')).toBe(3);
    expect(service.lossCount(LossView.HEAT_SYSTEM_EFFICIENCY, 'mod-1')).toBe(0);
  });

  it('counts auxiliary equipment items per scenario', () => {
    modification.set({ losses: {}, auxiliaryEquipment: [{} as AuxiliaryEquipmentItem] });

    expect(service.lossCount(AUXILIARY_EQUIPMENT_VIEW)).toBe(0);
    expect(service.lossCount(AUXILIARY_EQUIPMENT_VIEW, 'mod-1')).toBe(1);
  });

  it('ends the Expert View tabs with Auxiliary Equipment, outside the heat balance tabs', () => {
    expect(service.visibleExpertViewTabs().at(-1).view).toBe(AUXILIARY_EQUIPMENT_VIEW);
    expect(service.visibleHeatBalanceTabs().map(link => link.view)).not.toContain(AUXILIARY_EQUIPMENT_VIEW);
  });
});

describe('ProcessHeatingUiService focused field', () => {
  let service: ProcessHeatingUiService;
  let events: Subject<unknown>;
  let root: { params: object; data: object; firstChild: null };

  function navigate(data: object): void {
    root.data = data;
    events.next(new NavigationEnd(1, '/', '/'));
  }

  beforeEach(() => {
    events = new Subject();
    root = { params: {}, data: { childView: ROUTE_TOKENS.heatBalance, lossSubView: ROUTE_TOKENS.operations }, firstChild: null };
    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingUiService,
        { provide: Router, useValue: { events, routerState: { snapshot: { root } } } },
        { provide: ProcessHeatingAssessmentService, useValue: { heatingEquipmentConfiguration: signal(HeatingEquipmentConfiguration.FUEL_FIRED) } },
        { provide: STEPPED_ROUTES, useValue: [] },
        { provide: ProcessHeatingValidityService, useValue: VALID_BASELINE },
      ],
    });
    service = TestBed.inject(ProcessHeatingUiService);
  });

  it('keeps the focused field while the view is unchanged', () => {
    service.focusedFieldSignal.set('operatingHours');
    navigate({ childView: ROUTE_TOKENS.heatBalance, lossSubView: ROUTE_TOKENS.operations });

    expect(service.focusedFieldSignal()).toBe('operatingHours');
  });

  it('resets the focused field when the loss sub-view changes', () => {
    service.focusedFieldSignal.set('operatingHours');
    navigate({ childView: ROUTE_TOKENS.heatBalance, lossSubView: ROUTE_TOKENS.wallLosses });

    expect(service.focusedFieldSignal()).toBe('default');
  });

  it('resets the focused field when the child view changes', () => {
    service.focusedFieldSignal.set('implementationCost');
    navigate({ childView: ROUTE_TOKENS.assessmentSettings });

    expect(service.focusedFieldSignal()).toBe('default');
  });
  it('resets the focused field when switching Energy Validation sub-tabs', () => {
    navigate({ childView: ROUTE_TOKENS.meteredEnergy });
    service.focusedFieldSignal.set('fuelHeatingValue');
    navigate({ childView: ROUTE_TOKENS.designedEnergy });

    expect(service.focusedFieldSignal()).toBe('default');
  });

  it('leaves the results panel to Heat Balance and Energy Validation, which render their own', () => {
    expect(service.showResultsPanel()).toBeFalse();

    navigate({ childView: ROUTE_TOKENS.meteredEnergy });
    expect(service.showResultsPanel()).toBeFalse();
    expect(service.isEnergyValidationView()).toBeTrue();

    navigate({ childView: ROUTE_TOKENS.auxiliaryEquipment });
    expect(service.showResultsPanel()).toBeTrue();
    expect(service.isEnergyValidationView()).toBeFalse();
  });
});

describe('ProcessHeatingUiService Expert View tabs across energy sources', () => {
  let service: ProcessHeatingUiService;
  let baselineConfiguration: WritableSignal<HeatingEquipmentConfiguration>;
  let modificationConfigurations: WritableSignal<Record<string, HeatingEquipmentConfiguration>>;
  let processHeating: WritableSignal<PHAST>;

  beforeEach(() => {
    baselineConfiguration = signal<HeatingEquipmentConfiguration>(HeatingEquipmentConfiguration.FUEL_FIRED);
    modificationConfigurations = signal<Record<string, HeatingEquipmentConfiguration>>({});
    processHeating = signal<PHAST>({ modifications: [{ id: 'mod-1' }, { id: 'mod-2' }] as PHAST['modifications'] });
    const router = {
      events: new Subject(),
      routerState: { snapshot: { root: { params: {}, data: {}, firstChild: null } } },
    };
    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingUiService,
        { provide: Router, useValue: router },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            heatingEquipmentConfiguration: baselineConfiguration,
            processHeatingSignal: processHeating,
            scenarioConfiguration: (scenario: string) => modificationConfigurations()[scenario] ?? baselineConfiguration(),
          },
        },
        { provide: STEPPED_ROUTES, useValue: [] },
        { provide: ProcessHeatingValidityService, useValue: VALID_BASELINE },
      ],
    });
    service = TestBed.inject(ProcessHeatingUiService);
  });

  const expertViewTabs = (): string[] => service.visibleExpertViewTabs().map(link => link.view);

  it('starts with Fuel Switching and ends with Auxiliary Equipment', () => {
    expect(expertViewTabs()[0]).toBe(FUEL_SWITCHING_VIEW);
    expect(expertViewTabs().at(-1)).toBe(AUXILIARY_EQUIPMENT_VIEW);
  });

  it("shows the tabs of both the baseline's and the selected modification's energy sources", () => {
    modificationConfigurations.set({ 'mod-1': HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_EAF });

    expect(expertViewTabs()).toEqual(jasmine.arrayContaining([LossView.FLUE_GAS, LossView.GAS_LEAKAGE, LossView.ENERGY_INPUT, LossView.EXHAUST_GAS, LossView.SLAG]));
    expect(expertViewTabs()).not.toContain(LossView.HEAT_SYSTEM_EFFICIENCY);
  });

  it("follows the selected modification's energy source, falling back to the first modification", () => {
    modificationConfigurations.set({ 'mod-2': HeatingEquipmentConfiguration.STEAM });
    expect(service.selectedModificationId()).toBe('mod-1');
    expect(expertViewTabs()).not.toContain(LossView.HEAT_SYSTEM_EFFICIENCY);

    service.activeModificationIdSignal.set('mod-2');

    expect(service.selectedModificationId()).toBe('mod-2');
    expect(expertViewTabs()).toContain(LossView.HEAT_SYSTEM_EFFICIENCY);
  });

  it("shows only the baseline's tabs when there is no modification", () => {
    processHeating.set({ modifications: [] });

    expect(service.selectedModificationId()).toBeUndefined();
    expect(expertViewTabs()).toContain(LossView.FLUE_GAS);
    expect(expertViewTabs()).not.toContain(LossView.ENERGY_INPUT);
  });
});

describe('ProcessHeatingUiService tabs to visit', () => {
  let service: ProcessHeatingUiService;
  let router: { events: Subject<unknown>; routerState: { snapshot: { root: { params: object; data: object; firstChild: null } } } };

  function openView(childView: string): void {
    router.routerState.snapshot.root.data = { childView };
    router.events.next(new NavigationEnd(1, '/', '/'));
  }

  beforeEach(() => {
    router = {
      events: new Subject(),
      routerState: { snapshot: { root: { params: {}, data: {}, firstChild: null } } },
    };
    TestBed.configureTestingModule({
      providers: [
        ProcessHeatingUiService,
        { provide: Router, useValue: router },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            heatingEquipmentConfiguration: signal(HeatingEquipmentConfiguration.FUEL_FIRED),
            processHeatingSignal: signal<PHAST>({ modifications: [{ id: 'mod-1' }, { id: 'mod-2' }] as PHAST['modifications'] }),
            scenarioConfiguration: () => HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_EAF,
          },
        },
        { provide: STEPPED_ROUTES, useValue: [] },
        { provide: ProcessHeatingValidityService, useValue: VALID_BASELINE },
      ],
    });
    service = TestBed.inject(ProcessHeatingUiService);
    service.markTabsToVisit('mod-1', [LossView.OPERATIONS, LossView.SLAG]);
  });

  it('marks tabs for the given modification only', () => {
    expect(service.isTabToVisit('mod-1', LossView.SLAG)).toBeTrue();
    expect(service.isTabToVisit('mod-2', LossView.SLAG)).toBeFalse();
    expect(service.isTabToVisit('mod-1', LossView.WALL_LOSSES)).toBeFalse();
  });

  it('clears a tab once it is selected for the selected modification, whether or not anything is entered', () => {
    service.selectExpertViewTab(LossView.SLAG);

    expect(service.isTabToVisit('mod-1', LossView.SLAG)).toBeFalse();
    expect(service.isTabToVisit('mod-1', LossView.OPERATIONS)).toBeTrue();
  });

  it("leaves another modification's marks when a tab is selected", () => {
    service.markTabsToVisit('mod-2', [LossView.SLAG]);

    service.selectExpertViewTab(LossView.SLAG);

    expect(service.isTabToVisit('mod-2', LossView.SLAG)).toBeTrue();
  });

  it('clears the shown tab for the newly selected modification', () => {
    service.markTabsToVisit('mod-2', [LossView.SLAG]);
    service.selectExpertViewTab(LossView.SLAG);

    service.activeModificationIdSignal.set('mod-2');
    service.markShownTabVisited();

    expect(service.isTabToVisit('mod-2', LossView.SLAG)).toBeFalse();
  });

  it('replaces earlier marks on a later energy source change', () => {
    service.markTabsToVisit('mod-1', [LossView.HEAT_SYSTEM_EFFICIENCY]);

    expect(service.isTabToVisit('mod-1', LossView.SLAG)).toBeFalse();
    expect(service.isTabToVisit('mod-1', LossView.HEAT_SYSTEM_EFFICIENCY)).toBeTrue();
  });

  it("drops a deleted modification's marks", () => {
    service.clearTabsToVisit('mod-1');

    expect(service.isTabToVisit('mod-1', LossView.OPERATIONS)).toBeFalse();
  });

  describe('energy source notice', () => {
    it('names a marked tab on its first visit', () => {
      service.selectExpertViewTab(LossView.SLAG);

      expect(service.energySourceNotice()).toEqual({ modificationId: 'mod-1', view: LossView.SLAG });
    });

    it('reports the notice as shown only on its scenario and tab', () => {
      service.selectExpertViewTab(LossView.SLAG);

      expect(service.isEnergySourceNoticeShown('mod-1', LossView.SLAG)).toBeTrue();
      expect(service.isEnergySourceNoticeShown('baseline', LossView.SLAG)).toBeFalse();
      expect(service.isEnergySourceNoticeShown('mod-1', LossView.OPERATIONS)).toBeFalse();
    });

    it('names Operations on its first visit too', () => {
      service.selectExpertViewTab(LossView.OPERATIONS);

      expect(service.energySourceNotice()).toEqual({ modificationId: 'mod-1', view: LossView.OPERATIONS });
    });

    it('stays on when the shown tab is selected again', () => {
      service.selectExpertViewTab(LossView.SLAG);

      service.selectExpertViewTab(LossView.SLAG);

      expect(service.energySourceNotice()).toEqual({ modificationId: 'mod-1', view: LossView.SLAG });
    });

    it('stays off on a tab only a copied entry marked', () => {
      service.addTabToVisit(['mod-1'], LossView.WALL_LOSSES);

      service.selectExpertViewTab(LossView.WALL_LOSSES);

      expect(service.energySourceNotice()).toBeUndefined();
    });

    it('clears once another tab is shown, and stays off when the marked tab is shown again', () => {
      service.selectExpertViewTab(LossView.SLAG);
      service.selectExpertViewTab(LossView.WALL_LOSSES);

      expect(service.energySourceNotice()).toBeUndefined();

      service.selectExpertViewTab(LossView.SLAG);

      expect(service.energySourceNotice()).toBeUndefined();
    });

    it('stays off when a copied entry marks the tab again after its first visit', () => {
      service.selectExpertViewTab(LossView.SLAG);
      service.selectExpertViewTab(LossView.WALL_LOSSES);
      service.addTabToVisit(['mod-1'], LossView.SLAG);

      service.selectExpertViewTab(LossView.SLAG);

      expect(service.energySourceNotice()).toBeUndefined();
    });

    it("clears with a deleted modification's marks", () => {
      service.selectExpertViewTab(LossView.SLAG);

      service.clearTabsToVisit('mod-1');

      expect(service.energySourceNotice()).toBeUndefined();
    });
  });

  it('adds a tab to every given modification, keeping their earlier marks', () => {
    service.selectExpertViewTab(LossView.OPERATIONS);

    service.addTabToVisit(['mod-1', 'mod-2'], LossView.WALL_LOSSES);

    expect(service.isTabToVisit('mod-1', LossView.SLAG)).toBeTrue();
    expect(service.isTabToVisit('mod-1', LossView.WALL_LOSSES)).toBeTrue();
    expect(service.isTabToVisit('mod-2', LossView.WALL_LOSSES)).toBeTrue();
  });

  it('skips the tab Expert View shows for the selected modification', () => {
    openView(ROUTE_TOKENS.expertView);
    service.selectExpertViewTab(LossView.WALL_LOSSES);

    service.addTabToVisit(['mod-1', 'mod-2'], LossView.WALL_LOSSES);

    expect(service.isTabToVisit('mod-1', LossView.WALL_LOSSES)).toBeFalse();
    expect(service.isTabToVisit('mod-2', LossView.WALL_LOSSES)).toBeTrue();
  });

  it('marks the selected modification when Expert View is not open, even on its last shown tab', () => {
    service.selectExpertViewTab(LossView.WALL_LOSSES);
    openView(ROUTE_TOKENS.heatBalance);

    service.addTabToVisit(['mod-1', 'mod-2'], LossView.WALL_LOSSES);

    expect(service.isTabToVisit('mod-1', LossView.WALL_LOSSES)).toBeTrue();
    expect(service.isTabToVisit('mod-2', LossView.WALL_LOSSES)).toBeTrue();
  });
});
