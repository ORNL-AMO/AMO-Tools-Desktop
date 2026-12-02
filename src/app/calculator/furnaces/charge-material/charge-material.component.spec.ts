import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { ChargeMaterialComponent } from './charge-material.component';
import { ChargeMaterialService } from './charge-material.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { ChargeMaterial, EnergyData } from '../../../shared/models/phast/losses/chargeMaterial';
import { Settings } from '../../../shared/models/settings';
import { OperatingHours } from '../../../shared/models/operations';

const SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

function makeMaterial(name: string, chargeMaterialType: string = 'Solid'): ChargeMaterial {
  return { name, chargeMaterialType } as ChargeMaterial;
}

type ServiceSpy = jasmine.SpyObj<ChargeMaterialService> & {
  baselineData: BehaviorSubject<Array<ChargeMaterial>>;
  modificationData: BehaviorSubject<Array<ChargeMaterial>>;
  baselineEnergyData: BehaviorSubject<EnergyData>;
  modificationEnergyData: BehaviorSubject<EnergyData>;
  modalOpen: BehaviorSubject<boolean>;
  collapseMapping: BehaviorSubject<{ [index: number]: boolean }>;
  resetData: BehaviorSubject<boolean>;
  currentField: BehaviorSubject<string>;
};

function makeServiceSpy(): ServiceSpy {
  const spy = jasmine.createSpyObj('ChargeMaterialService', [
    'calculate', 'initDefaultEmptyOutput', 'initDefaultEmptyInputs', 'addLoss', 'initModification', 'generateExampleData'
  ]) as ServiceSpy;
  spy.baselineData = new BehaviorSubject([makeMaterial('Baseline A')]);
  spy.modificationData = new BehaviorSubject(undefined);
  spy.baselineEnergyData = new BehaviorSubject(undefined);
  spy.modificationEnergyData = new BehaviorSubject(undefined);
  spy.modalOpen = new BehaviorSubject(false);
  spy.collapseMapping = new BehaviorSubject({});
  spy.resetData = new BehaviorSubject(undefined);
  spy.currentField = new BehaviorSubject('default');
  spy.initModification.and.callFake(() => {
    spy.modificationData.next(JSON.parse(JSON.stringify(spy.baselineData.getValue())));
  });
  return spy;
}

describe('ChargeMaterialComponent', () => {
  let fixture: ComponentFixture<ChargeMaterialComponent>;
  let component: ChargeMaterialComponent;
  let service: ServiceSpy;
  let analyticsSpy: jasmine.SpyObj<AnalyticsService>;
  let settingsDbMock: Partial<SettingsDbService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function baselinePanel(): HTMLElement {
    return query('.calculator-panel-container:not(.modification):not(.help-panel)');
  }

  function modificationPanel(): HTMLElement {
    return query('.calculator-panel-container.modification');
  }

  function cards(panel: HTMLElement): HTMLElement[] {
    return Array.from(panel.querySelectorAll('.form-card'));
  }

  // Child form tags rendered inside one card, in order.
  function cardForms(card: HTMLElement): string[] {
    return Array.from(card.querySelectorAll('app-material-name-form, app-energy-form, select, app-solid-material-form, app-liquid-material-form, app-gas-material-form'))
      .map(el => el.tagName.toLowerCase());
  }

  function createComponent(inputs: { inTreasureHunt?: boolean; settings?: Settings } = {}): void {
    fixture = TestBed.createComponent(ChargeMaterialComponent);
    component = fixture.componentInstance;
    if (inputs.settings) {
      fixture.componentRef.setInput('settings', inputs.settings);
    }
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    fixture.componentRef.setInput('operatingHours', { hoursPerYear: 4000 } as OperatingHours);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = makeServiceSpy();
    analyticsSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbMock = { globalSettings: { unitsOfMeasure: 'Metric' } as Settings };
    await TestBed.configureTestingModule({
      declarations: [ChargeMaterialComponent],
      imports: [FormsModule],
      providers: [
        { provide: ChargeMaterialService, useValue: service },
        { provide: SettingsDbService, useValue: settingsDbMock },
        { provide: AnalyticsService, useValue: analyticsSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends analytics, keeps given settings and uses existing inputs', () => {
      createComponent({ settings: SETTINGS });
      expect(analyticsSpy.sendEvent).toHaveBeenCalledWith('calculator-PH-charge-material');
      expect(component.settings).toBe(SETTINGS);
      expect(service.initDefaultEmptyInputs).not.toHaveBeenCalled();
      expect(component.baselineData).toBe(service.baselineData.getValue());
    });

    it('falls back to global settings and initializes empty inputs when none exist', () => {
      service.baselineData.next(undefined);
      createComponent();
      expect(component.settings).toBe(settingsDbMock.globalSettings);
      expect(service.initDefaultEmptyOutput).toHaveBeenCalled();
      expect(service.initDefaultEmptyInputs).toHaveBeenCalled();
    });

    it('uses the default panel tab from global settings', () => {
      settingsDbMock.globalSettings.defaultPanelTab = 'help';
      createComponent();
      expect(component.tabSelect).toBe('help');
    });

    it('marks a modification as existing when modification data is present', () => {
      service.modificationData.next([makeMaterial('Mod A')]);
      createComponent();
      expect(component.modificationExists).toBeTrue();
    });
  });

  describe('reactive observers', () => {
    it('recalculates when any input subject emits', () => {
      createComponent({ settings: SETTINGS });
      service.calculate.calls.reset();
      service.baselineData.next([makeMaterial('B')]);
      service.modificationData.next([makeMaterial('M')]);
      service.baselineEnergyData.next({} as EnergyData);
      service.modificationEnergyData.next({} as EnergyData);
      expect(service.calculate).toHaveBeenCalledTimes(4);
      expect(service.calculate).toHaveBeenCalledWith(SETTINGS);
    });

    it('tracks the modal open state', () => {
      createComponent();
      service.modalOpen.next(true);
      expect(component.isModalOpen).toBeTrue();
    });
  });

  describe('user actions', () => {
    it('adds a loss with treasure hunt hours only in treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      component.addLoss();
      expect(service.addLoss).toHaveBeenCalledWith(4000, false);
      fixture.componentRef.setInput('inTreasureHunt', false);
      component.addLoss();
      expect(service.addLoss).toHaveBeenCalledWith(undefined, false);
    });

    it('creates a modification and selects it', () => {
      createComponent();
      component.createModification();
      expect(service.initModification).toHaveBeenCalled();
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeFalse();
    });

    it('resets data', () => {
      service.modificationData.next([makeMaterial('Mod A')]);
      createComponent();
      service.collapseMapping.next({ 0: true });
      component.btnResetData();
      expect(component.modificationExists).toBeFalse();
      expect(service.initDefaultEmptyInputs).toHaveBeenCalled();
      expect(service.collapseMapping.getValue()).toEqual({});
      expect(service.resetData.getValue()).toBeTrue();
    });

    it('generates example data', () => {
      createComponent({ settings: SETTINGS });
      component.btnGenerateExample();
      expect(component.modificationExists).toBeTrue();
      expect(service.generateExampleData).toHaveBeenCalledWith(SETTINGS);
    });

    it('changes the modification material type to match the baseline', () => {
      service.modificationData.next([makeMaterial('Mod A', 'Solid')]);
      createComponent();
      component.changeMaterialType(0, 'Gas');
      expect(service.modificationData.getValue()[0].chargeMaterialType).toBe('Gas');
      expect(service.initDefaultEmptyOutput).toHaveBeenCalled();
    });

    it('selects panels from the small screen tabs', () => {
      createComponent();
      component.setSmallScreenTab('modification');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('baseline');
      expect(component.baselineSelected).toBeTrue();
    });
  });

  describe('template visibility: treasure hunt header', () => {
    it('hides save/cancel outside treasure hunt', () => {
      createComponent();
      expect(query('.treasure-hunt-help')).toBeNull();
      expect(query('.fa-save')).toBeNull();
    });

    it('shows save/cancel in treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      expect(query('.treasure-hunt-help')).not.toBeNull();
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-times')).not.toBeNull();
    });
  });

  describe('template visibility: baseline losses', () => {
    it('renders a card per baseline loss', () => {
      service.baselineData.next([makeMaterial('A'), makeMaterial('B'), makeMaterial('C')]);
      createComponent();
      expect(cards(baselinePanel()).length).toBe(3);
    });

    it('renders the energy form only on the first loss', () => {
      service.baselineData.next([makeMaterial('A'), makeMaterial('B')]);
      createComponent();
      const [first, second] = cards(baselinePanel());
      expect(cardForms(first)).toEqual(['app-material-name-form', 'app-energy-form', 'select', 'app-solid-material-form']);
      expect(cardForms(second)).toEqual(['app-material-name-form', 'select', 'app-solid-material-form']);
    });

    const TYPE_CASES: Array<[type: string, tag: string]> = [
      ['Solid', 'app-solid-material-form'],
      ['Liquid', 'app-liquid-material-form'],
      ['Gas', 'app-gas-material-form'],
    ];

    TYPE_CASES.forEach(([type, tag]) => {
      it(`renders only the ${type} form for a ${type} loss`, () => {
        service.baselineData.next([makeMaterial('A', type)]);
        createComponent();
        const forms = cardForms(cards(baselinePanel())[0]).filter(t => t.endsWith('-material-form') && t !== 'app-material-name-form');
        expect(forms).toEqual([tag]);
      });
    });

    it('renders no material form for an unknown type', () => {
      service.baselineData.next([makeMaterial('A', 'Plasma')]);
      createComponent();
      expect(cardForms(cards(baselinePanel())[0])).toEqual(['app-material-name-form', 'app-energy-form', 'select']);
    });

    it('hides the energy form and type select for a collapsed loss but keeps its material form', () => {
      service.baselineData.next([makeMaterial('A'), makeMaterial('B', 'Gas')]);
      service.collapseMapping.next({ 0: true, 1: true });
      createComponent();
      const [first, second] = cards(baselinePanel());
      expect(cardForms(first)).toEqual(['app-material-name-form', 'app-solid-material-form']);
      expect(cardForms(second)).toEqual(['app-material-name-form', 'app-gas-material-form']);
    });

    it('keeps the type select shown when the collapse state is false', () => {
      service.collapseMapping.next({ 0: false });
      createComponent();
      expect(cardForms(cards(baselinePanel())[0])).toContain('select');
    });

    it('updates the list when baseline data changes', () => {
      createComponent();
      service.baselineData.next([makeMaterial('A'), makeMaterial('B')]);
      fixture.detectChanges();
      expect(cards(baselinePanel()).length).toBe(2);
    });

    it('keeps the remaining loss DOM node when the first loss is removed', () => {
      const a = makeMaterial('A');
      const b = makeMaterial('B', 'Gas');
      service.baselineData.next([a, b]);
      createComponent();
      const secondCard = cards(baselinePanel())[1];
      service.baselineData.next([b]);
      fixture.detectChanges();
      const remaining = cards(baselinePanel());
      expect(remaining.length).toBe(1);
      expect(remaining[0]).toBe(secondCard);
    });
  });

  describe('template visibility: modification', () => {
    it('shows the add-modification message when no modification exists', () => {
      createComponent();
      expect(modificationPanel().querySelector('.no-data')).not.toBeNull();
      expect(cards(modificationPanel()).length).toBe(0);
    });

    it('shows modification cards after creating a modification', () => {
      service.baselineData.next([makeMaterial('A'), makeMaterial('B', 'Liquid')]);
      createComponent();
      component.createModification();
      fixture.detectChanges();
      expect(modificationPanel().querySelector('.no-data')).toBeNull();
      const [first, second] = cards(modificationPanel());
      expect(cardForms(first)).toEqual(['app-material-name-form', 'app-energy-form', 'app-solid-material-form']);
      expect(cardForms(second)).toEqual(['app-material-name-form', 'app-liquid-material-form']);
    });

    it('hides the modification energy form when the first loss is collapsed', () => {
      service.modificationData.next([makeMaterial('M', 'Gas')]);
      service.collapseMapping.next({ 0: true });
      createComponent();
      expect(cardForms(cards(modificationPanel())[0])).toEqual(['app-material-name-form', 'app-gas-material-form']);
    });

    it('hides modification cards again after reset', () => {
      service.modificationData.next([makeMaterial('M')]);
      createComponent();
      expect(cards(modificationPanel()).length).toBe(1);
      component.btnResetData();
      fixture.detectChanges();
      expect(cards(modificationPanel()).length).toBe(0);
      expect(modificationPanel().querySelector('.no-data')).not.toBeNull();
    });

    it('keeps the remaining modification DOM node when the first loss is removed', () => {
      const a = makeMaterial('A');
      const b = makeMaterial('B');
      service.modificationData.next([a, b]);
      createComponent();
      const secondCard = cards(modificationPanel())[1];
      service.modificationData.next([b]);
      fixture.detectChanges();
      const remaining = cards(modificationPanel());
      expect(remaining.length).toBe(1);
      expect(remaining[0]).toBe(secondCard);
    });
  });

  describe('template visibility: results/help tabs', () => {
    it('shows results by default', () => {
      createComponent();
      expect(query('app-charge-material-results')).not.toBeNull();
      expect(query('app-charge-material-help')).toBeNull();
    });

    it('switches to help and back', () => {
      createComponent();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-charge-material-results')).toBeNull();
      expect(query('app-charge-material-help')).not.toBeNull();
      component.setTab('results');
      fixture.detectChanges();
      expect(query('app-charge-material-results')).not.toBeNull();
      expect(query('app-charge-material-help')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops recalculating after destroy', () => {
      createComponent();
      service.calculate.calls.reset();
      fixture.destroy();
      service.baselineData.next([makeMaterial('X')]);
      service.modificationData.next([makeMaterial('Y')]);
      service.baselineEnergyData.next({} as EnergyData);
      service.modificationEnergyData.next({} as EnergyData);
      service.modalOpen.next(true);
      expect(service.calculate).not.toHaveBeenCalled();
      expect(component.isModalOpen).toBeFalse();
    });
  });
});
