import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AtmosphereComponent } from './atmosphere.component';
import { AtmosphereService } from './atmosphere.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { AtmosphereLoss, AtmosphereLossOutput } from '../../../shared/models/phast/losses/atmosphereLoss';
import { OperatingHours } from '../../../shared/models/operations';
import { Settings } from '../../../shared/models/settings';

function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return { unitsOfMeasure: 'Imperial', ...overrides } as Settings;
}

function makeLoss(name: string): AtmosphereLoss {
  return { name, atmosphereGas: 1, specificHeat: 0.02, inletTemperature: 100, outletTemperature: 1400, flowRate: 1200, correctionFactor: 1 };
}

describe('AtmosphereComponent', () => {
  let component: AtmosphereComponent;
  let fixture: ComponentFixture<AtmosphereComponent>;
  let serviceSpy: jasmine.SpyObj<AtmosphereService>;
  let analyticsSpy: jasmine.SpyObj<AnalyticsService>;
  let settingsDbStub: Partial<SettingsDbService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function panels(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.panel-group > .calculator-panel-container'));
  }

  function baselineForms(): Array<HTMLElement> {
    return Array.from(panels()[0].querySelectorAll('app-atmosphere-form'));
  }

  function modificationForms(): Array<HTMLElement> {
    return Array.from(panels()[1].querySelectorAll('app-atmosphere-form'));
  }

  function noDataMessage(): HTMLElement | null {
    return panels()[1].querySelector('.no-data');
  }

  function tabLink(label: string): HTMLElement {
    const tabs: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.panel-tab-item a'));
    return tabs.find(tab => tab.textContent.trim() === label);
  }

  function createComponent(inputs: { settings?: Settings, inTreasureHunt?: boolean, operatingHours?: OperatingHours } = {}): void {
    fixture = TestBed.createComponent(AtmosphereComponent);
    component = fixture.componentInstance;
    if (inputs.settings) {
      fixture.componentRef.setInput('settings', inputs.settings);
    }
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    if (inputs.operatingHours) {
      fixture.componentRef.setInput('operatingHours', inputs.operatingHours);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('AtmosphereService', ['initDefaultEmptyInputs', 'initDefaultEmptyOutput', 'calculate', 'addLoss', 'initModification', 'generateExampleData']);
    serviceSpy.baselineData = new BehaviorSubject<Array<AtmosphereLoss>>(undefined);
    serviceSpy.modificationData = new BehaviorSubject<Array<AtmosphereLoss>>(undefined);
    serviceSpy.output = new BehaviorSubject<AtmosphereLossOutput>(undefined);
    serviceSpy.resetData = new BehaviorSubject<boolean>(undefined);
    serviceSpy.modalOpen = new BehaviorSubject<boolean>(false);
    serviceSpy.currentField = new BehaviorSubject<string>('default');
    serviceSpy.initDefaultEmptyInputs.and.callFake(() => serviceSpy.baselineData.next([makeLoss('Loss #1')]));
    serviceSpy.initModification.and.callFake(() => serviceSpy.modificationData.next([makeLoss('Mod #1')]));
    analyticsSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbStub = { globalSettings: makeSettings({ unitsOfMeasure: 'Metric' }) };

    await TestBed.configureTestingModule({
      declarations: [AtmosphereComponent],
      providers: [
        { provide: AtmosphereService, useValue: serviceSpy },
        { provide: SettingsDbService, useValue: settingsDbStub },
        { provide: AnalyticsService, useValue: analyticsSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  describe('initialization', () => {
    it('sends the analytics event and falls back to global settings', () => {
      createComponent();
      expect(analyticsSpy.sendEvent).toHaveBeenCalledWith('calculator-PH-atmosphere');
      expect(component.settings).toBe(settingsDbStub.globalSettings);
    });

    it('initializes empty inputs and output when none exist', () => {
      createComponent();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalled();
      expect(serviceSpy.initDefaultEmptyOutput).toHaveBeenCalled();
      expect(component.modificationExists).toBeFalse();
    });

    it('keeps existing baseline and detects an existing modification', () => {
      serviceSpy.baselineData.next([makeLoss('A')]);
      serviceSpy.modificationData.next([makeLoss('B')]);
      createComponent();
      expect(serviceSpy.initDefaultEmptyInputs).not.toHaveBeenCalled();
      expect(component.modificationExists).toBeTrue();
    });

    it('uses the default panel tab from global settings', () => {
      settingsDbStub.globalSettings.defaultPanelTab = 'help';
      createComponent();
      expect(component.tabSelect).toBe('help');
    });
  });

  describe('observers and calculation triggers', () => {
    it('calculates when baseline or modification data changes', () => {
      const settings = makeSettings();
      createComponent({ settings });
      serviceSpy.calculate.calls.reset();
      serviceSpy.baselineData.next([makeLoss('A')]);
      serviceSpy.modificationData.next([makeLoss('B')]);
      expect(serviceSpy.calculate).toHaveBeenCalledTimes(2);
      expect(serviceSpy.calculate).toHaveBeenCalledWith(settings);
    });

    it('tracks the modal open state and output', () => {
      createComponent();
      const output = { energyUnit: 'MMBtu' } as AtmosphereLossOutput;
      serviceSpy.modalOpen.next(true);
      serviceSpy.output.next(output);
      expect(component.isModalOpen).toBeTrue();
      expect(component.output).toBe(output);
    });

    it('unsubscribes on destroy', () => {
      createComponent();
      fixture.destroy();
      serviceSpy.calculate.calls.reset();
      serviceSpy.baselineData.next([makeLoss('A')]);
      serviceSpy.modificationData.next([makeLoss('B')]);
      serviceSpy.modalOpen.next(true);
      expect(serviceSpy.calculate).not.toHaveBeenCalled();
      expect(component.isModalOpen).toBeFalse();
    });
  });

  describe('template visibility: treasure hunt actions', () => {
    it('hides the save and cancel actions outside treasure hunt', () => {
      createComponent();
      expect(query('.fa-save')).toBeNull();
      expect(query('.fa-times')).toBeNull();
    });

    it('shows the save and cancel actions in treasure hunt', () => {
      createComponent({ inTreasureHunt: true, operatingHours: { hoursPerYear: 5000 } as OperatingHours });
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-times')).not.toBeNull();
      expect(query('.treasure-hunt-help')).not.toBeNull();
    });
  });

  describe('baseline losses', () => {
    it('renders one form per baseline loss', () => {
      serviceSpy.baselineData.next([makeLoss('A'), makeLoss('B'), makeLoss('C')]);
      createComponent();
      expect(baselineForms().length).toBe(3);
    });

    it('renders no forms for an empty baseline', () => {
      serviceSpy.baselineData.next([]);
      createComponent();
      expect(baselineForms().length).toBe(0);
    });

    it('adds and removes forms when baseline data changes', () => {
      createComponent();
      expect(baselineForms().length).toBe(1);
      serviceSpy.baselineData.next([makeLoss('A'), makeLoss('B')]);
      fixture.detectChanges();
      expect(baselineForms().length).toBe(2);
    });

    it('keeps the remaining form element when the first loss is removed', () => {
      const first = makeLoss('A');
      const second = makeLoss('B');
      serviceSpy.baselineData.next([first, second]);
      createComponent();
      const secondForm = baselineForms()[1];
      serviceSpy.baselineData.next([second]);
      fixture.detectChanges();
      expect(baselineForms().length).toBe(1);
      expect(baselineForms()[0]).toBe(secondForm);
    });

    it('adds a loss with treasure hunt hours', () => {
      createComponent({ inTreasureHunt: true, operatingHours: { hoursPerYear: 5000 } as OperatingHours });
      query('.add-loss').click();
      expect(serviceSpy.addLoss).toHaveBeenCalledWith(5000, false);
    });

    it('adds a loss without hours outside treasure hunt', () => {
      createComponent();
      component.createModification();
      query('.add-loss').click();
      expect(serviceSpy.addLoss).toHaveBeenCalledWith(undefined, true);
    });
  });

  describe('modification', () => {
    it('shows the no-data message without a modification', () => {
      createComponent();
      expect(noDataMessage()).not.toBeNull();
      expect(modificationForms().length).toBe(0);
    });

    it('creates a modification from the no-data button', () => {
      createComponent();
      (noDataMessage().querySelector('button') as HTMLElement).click();
      fixture.detectChanges();
      expect(serviceSpy.initModification).toHaveBeenCalled();
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeFalse();
      expect(noDataMessage()).toBeNull();
      expect(modificationForms().length).toBe(1);
    });

    it('renders one form per modification loss', () => {
      serviceSpy.baselineData.next([makeLoss('A'), makeLoss('B')]);
      serviceSpy.modificationData.next([makeLoss('C'), makeLoss('D')]);
      createComponent();
      expect(modificationForms().length).toBe(2);
      expect(noDataMessage()).toBeNull();
    });

    it('keeps the remaining modification form element when the first loss is removed', () => {
      const first = makeLoss('A');
      const second = makeLoss('B');
      serviceSpy.baselineData.next([makeLoss('X'), makeLoss('Y')]);
      serviceSpy.modificationData.next([first, second]);
      createComponent();
      const secondForm = modificationForms()[1];
      serviceSpy.modificationData.next([second]);
      fixture.detectChanges();
      expect(modificationForms().length).toBe(1);
      expect(modificationForms()[0]).toBe(secondForm);
    });

    it('hides the modification after reset', () => {
      serviceSpy.baselineData.next([makeLoss('A')]);
      serviceSpy.modificationData.next([makeLoss('B')]);
      createComponent();
      query('.btn-secondary').click();
      fixture.detectChanges();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalled();
      expect(serviceSpy.resetData.getValue()).toBeTrue();
      expect(noDataMessage()).not.toBeNull();
      expect(modificationForms().length).toBe(0);
    });

    it('shows the modification after generating an example', () => {
      const settings = makeSettings();
      createComponent({ settings });
      serviceSpy.generateExampleData.and.callFake(() => serviceSpy.modificationData.next([makeLoss('Mod')]));
      query('.btn-form').click();
      fixture.detectChanges();
      expect(serviceSpy.generateExampleData).toHaveBeenCalledWith(settings);
      expect(noDataMessage()).toBeNull();
      expect(modificationForms().length).toBe(1);
    });
  });

  describe('template visibility: help panel tabs', () => {
    it('shows results by default', () => {
      createComponent();
      expect(query('app-atmosphere-results')).not.toBeNull();
      expect(query('app-atmosphere-help')).toBeNull();
    });

    it('switches to help and back when tabs are clicked', () => {
      createComponent();
      tabLink('Help').click();
      fixture.detectChanges();
      expect(query('app-atmosphere-help')).not.toBeNull();
      expect(query('app-atmosphere-results')).toBeNull();

      tabLink('Results').click();
      fixture.detectChanges();
      expect(query('app-atmosphere-results')).not.toBeNull();
      expect(query('app-atmosphere-help')).toBeNull();
    });
  });

  describe('panel selection', () => {
    it('selects the modification and baseline panels on click', () => {
      createComponent();
      panels()[1].click();
      expect(component.baselineSelected).toBeFalse();
      panels()[0].click();
      expect(component.baselineSelected).toBeTrue();
    });

    it('sets the selected panel from the small screen tabs', () => {
      createComponent();
      component.setSmallScreenTab('modification');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('details');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('baseline');
      expect(component.baselineSelected).toBeTrue();
    });
  });
});
