import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { ROUTE_TOKENS } from '../constants/process-heating-routes';
import { PHAST } from '../models/phast';
import { AUXILIARY_EQUIPMENT_VIEW, FUEL_SWITCHING_VIEW, HeatingEquipmentConfiguration, LossView } from '../models/views';
import { STEPPED_ROUTES } from '../routing/stepped-routes';
import { ExpertViewTabStateService } from './expert-view-tab-state.service';
import { ProcessHeatingAssessmentService } from './process-heating-assessment.service';
import { ProcessHeatingUiService } from './process-heating-ui.service';
import { ProcessHeatingValidityService } from './process-heating-validity.service';

const VALID_BASELINE = {
  isAssessmentSettingsValid: signal(true),
  scenarioValidity: () => ({ isValid: true }),
};

describe('ExpertViewTabStateService Expert View tabs across energy sources', () => {
  let service: ExpertViewTabStateService;
  let uiService: ProcessHeatingUiService;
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
        ExpertViewTabStateService,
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
    uiService = TestBed.inject(ProcessHeatingUiService);
    service = TestBed.inject(ExpertViewTabStateService);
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
    expect(uiService.selectedModificationId()).toBe('mod-1');
    expect(expertViewTabs()).not.toContain(LossView.HEAT_SYSTEM_EFFICIENCY);

    uiService.activeModificationIdSignal.set('mod-2');

    expect(uiService.selectedModificationId()).toBe('mod-2');
    expect(expertViewTabs()).toContain(LossView.HEAT_SYSTEM_EFFICIENCY);
  });

  it("shows only the baseline's tabs when there is no modification", () => {
    processHeating.set({ modifications: [] });

    expect(uiService.selectedModificationId()).toBeUndefined();
    expect(expertViewTabs()).toContain(LossView.FLUE_GAS);
    expect(expertViewTabs()).not.toContain(LossView.ENERGY_INPUT);
  });
});

describe('ExpertViewTabStateService tabs to visit', () => {
  let service: ExpertViewTabStateService;
  let uiService: ProcessHeatingUiService;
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
        ExpertViewTabStateService,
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
    uiService = TestBed.inject(ProcessHeatingUiService);
    service = TestBed.inject(ExpertViewTabStateService);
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

    uiService.activeModificationIdSignal.set('mod-2');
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
