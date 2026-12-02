import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { LeakageComponent } from './leakage.component';
import { LeakageService } from './leakage.service';
import { FlueGasService } from '../flue-gas/flue-gas.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Settings } from '../../../shared/models/settings';
import { OperatingHours } from '../../../shared/models/operations';
import { LeakageLoss, LeakageLossOutput } from '../../../shared/models/phast/losses/leakageLoss';
import { LeakageLossTreasureHunt, Treasure } from '../../../shared/models/treasure-hunt';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial', defaultPanelTab: 'results' } as Settings;
const MOCK_OPERATING_HOURS = { hoursPerYear: 5000 } as OperatingHours;

function makeLoss(name: string, energySourceType: string = 'Fuel'): LeakageLoss {
  return { name, energySourceType } as LeakageLoss;
}

function makeOutput(): LeakageLossOutput {
  return {
    baseline: { totalFuelUse: 0, grossLoss: 0, totalFuelCost: 0, losses: [] },
    modification: { totalFuelUse: 0, grossLoss: 0, totalFuelCost: 0, losses: [] },
    fuelSavings: 0,
    costSavings: 0,
    energyUnit: 'MMBtu',
  };
}

function makeServiceSpy(): jasmine.SpyObj<LeakageService> {
  const spy = jasmine.createSpyObj<LeakageService>('LeakageService', [
    'calculate', 'addLoss', 'initModification', 'initDefaultEmptyInputs', 'initTreasureHuntEmptyInputs', 'generateExampleData',
  ]);
  spy.baselineData = new BehaviorSubject<Array<LeakageLoss>>(undefined);
  spy.modificationData = new BehaviorSubject<Array<LeakageLoss>>(undefined);
  spy.output = new BehaviorSubject<LeakageLossOutput>(makeOutput());
  spy.modalOpen = new BehaviorSubject<boolean>(false);
  spy.resetData = new BehaviorSubject<boolean>(undefined);
  spy.energySourceType = new BehaviorSubject<string>(undefined);
  spy.currentField = new BehaviorSubject<string>('default');
  spy.initDefaultEmptyInputs.and.callFake(() => spy.baselineData.next([makeLoss('Loss #1')]));
  spy.initTreasureHuntEmptyInputs.and.callFake(() => spy.baselineData.next([makeLoss('Loss #1', 'Natural Gas')]));
  return spy;
}

describe('LeakageComponent', () => {
  let component: LeakageComponent;
  let fixture: ComponentFixture<LeakageComponent>;
  let serviceSpy: jasmine.SpyObj<LeakageService>;
  let flueGasServiceStub: Partial<FlueGasService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getPanels(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.calculator-panel-container'));
  }

  function getBaselineForms(): Array<HTMLElement> {
    return Array.from(getPanels()[0].querySelectorAll('app-leakage-form'));
  }

  function getModificationForms(): Array<HTMLElement> {
    return Array.from(getPanels()[1].querySelectorAll('app-leakage-form'));
  }

  function getNoDataMessage(): HTMLElement | null {
    return getPanels()[1].querySelector('.no-data');
  }

  function createComponent(inputs: { inTreasureHunt?: boolean, operatingHours?: OperatingHours } = {}): void {
    fixture = TestBed.createComponent(LeakageComponent);
    component = fixture.componentInstance;
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    if (inputs.operatingHours !== undefined) {
      fixture.componentRef.setInput('operatingHours', inputs.operatingHours);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = makeServiceSpy();
    flueGasServiceStub = {
      baselineData: new BehaviorSubject(undefined),
      modificationData: new BehaviorSubject(undefined),
    };
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);

    await TestBed.configureTestingModule({
      declarations: [LeakageComponent],
      providers: [
        { provide: LeakageService, useValue: serviceSpy },
        { provide: FlueGasService, useValue: flueGasServiceStub },
        { provide: SettingsDbService, useValue: { globalSettings: MOCK_SETTINGS } },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event and uses global settings and default tab', () => {
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-PH-leakage');
      expect(component.settings).toBe(MOCK_SETTINGS);
      expect(component.tabSelect).toBe('results');
    });

    it('initializes default inputs and calculates when the service has no data', () => {
      createComponent();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalled();
      expect(component.baselineData).toEqual([makeLoss('Loss #1')]);
      expect(serviceSpy.calculate).toHaveBeenCalledWith(MOCK_SETTINGS);
      expect(component.modificationExists).toBeFalse();
    });

    it('initializes treasure hunt inputs from the operating hours', () => {
      createComponent({ inTreasureHunt: true, operatingHours: MOCK_OPERATING_HOURS });
      expect(serviceSpy.initTreasureHuntEmptyInputs).toHaveBeenCalledWith(5000, MOCK_SETTINGS);
      expect(serviceSpy.initDefaultEmptyInputs).not.toHaveBeenCalled();
    });

    it('keeps existing data and marks the modification as existing', () => {
      serviceSpy.baselineData.next([makeLoss('Existing')]);
      serviceSpy.modificationData.next([makeLoss('Existing Mod')]);
      createComponent();
      expect(serviceSpy.initDefaultEmptyInputs).not.toHaveBeenCalled();
      expect(component.modificationData).toEqual([makeLoss('Existing Mod')]);
      expect(component.modificationExists).toBeTrue();
    });

    it('tracks the modal open state', () => {
      createComponent();
      serviceSpy.modalOpen.next(true);
      expect(component.isModalOpen).toBeTrue();
    });
  });

  describe('template visibility', () => {
    it('hides the treasure hunt actions outside treasure hunt', () => {
      createComponent();
      expect(query('.treasure-hunt-help')).toBeNull();
      expect(query('.fa-save')).toBeNull();
    });

    it('shows the treasure hunt actions in treasure hunt', () => {
      createComponent({ inTreasureHunt: true, operatingHours: MOCK_OPERATING_HOURS });
      expect(query('.treasure-hunt-help')).not.toBeNull();
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-times')).not.toBeNull();
    });

    it('renders one baseline form per baseline loss', () => {
      createComponent();
      serviceSpy.baselineData.next([makeLoss('A'), makeLoss('B'), makeLoss('C')]);
      fixture.detectChanges();
      expect(getBaselineForms().length).toBe(3);
    });

    it('shows the no-data message and no modification forms without a modification', () => {
      createComponent();
      expect(getNoDataMessage()).not.toBeNull();
      expect(getNoDataMessage().textContent).toContain('Add Modified');
      expect(getModificationForms().length).toBe(0);
    });

    it('shows modification forms and hides the no-data message when a modification exists', () => {
      createComponent();
      serviceSpy.modificationData.next([makeLoss('A'), makeLoss('B')]);
      component.modificationExists = true;
      fixture.detectChanges();
      expect(getNoDataMessage()).toBeNull();
      expect(getModificationForms().length).toBe(2);
    });

    it('shows results and hides help on the results tab', () => {
      createComponent();
      expect(query('app-leakage-results')).not.toBeNull();
      expect(query('app-leakage-help')).toBeNull();
    });

    it('shows help and hides results on the help tab', () => {
      createComponent();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-leakage-help')).not.toBeNull();
      expect(query('app-leakage-results')).toBeNull();
    });

    it('hides both results and help for an unknown tab', () => {
      createComponent();
      component.setTab('other');
      fixture.detectChanges();
      expect(query('app-leakage-help')).toBeNull();
      expect(query('app-leakage-results')).toBeNull();
    });
  });

  describe('loss list tracking', () => {
    it('keeps the remaining form element when the first loss is removed', () => {
      const first = makeLoss('First');
      const second = makeLoss('Second');
      createComponent();
      serviceSpy.baselineData.next([first, second]);
      fixture.detectChanges();
      const secondElement = getBaselineForms()[1];

      serviceSpy.baselineData.next([second]);
      fixture.detectChanges();

      expect(getBaselineForms().length).toBe(1);
      expect(getBaselineForms()[0]).toBe(secondElement);
    });
  });

  describe('user actions', () => {
    it('adds a loss without treasure hunt hours', () => {
      createComponent();
      component.addLoss();
      expect(serviceSpy.addLoss).toHaveBeenCalledWith(undefined, false);
    });

    it('adds a loss with treasure hunt hours', () => {
      createComponent({ inTreasureHunt: true, operatingHours: MOCK_OPERATING_HOURS });
      component.modificationExists = true;
      component.addLoss();
      expect(serviceSpy.addLoss).toHaveBeenCalledWith(5000, true);
    });

    it('creates a modification and selects it', () => {
      createComponent();
      component.createModification();
      fixture.detectChanges();
      expect(serviceSpy.initModification).toHaveBeenCalled();
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeFalse();
      expect(getNoDataMessage()).toBeNull();
    });

    it('resets data and removes the modification', () => {
      createComponent();
      component.modificationExists = true;
      serviceSpy.initDefaultEmptyInputs.calls.reset();
      component.btnResetData();
      expect(component.modificationExists).toBeFalse();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalled();
      expect(serviceSpy.resetData.getValue()).toBeTrue();
    });

    it('generates example data with a modification', () => {
      createComponent();
      component.btnGenerateExample();
      expect(component.modificationExists).toBeTrue();
      expect(serviceSpy.generateExampleData).toHaveBeenCalledWith(MOCK_SETTINGS, undefined);
    });

    it('switches the selected panel from the small screen tabs', () => {
      createComponent();
      component.setSmallScreenTab('modification');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('baseline');
      expect(component.baselineSelected).toBeTrue();
      component.setSmallScreenTab('details');
      expect(component.baselineSelected).toBeTrue();
      expect(component.smallScreenTab).toBe('details');
    });

    it('emits the treasure hunt save payload', () => {
      createComponent({ inTreasureHunt: true, operatingHours: MOCK_OPERATING_HOURS });
      const emitted: Array<LeakageLossTreasureHunt> = [];
      component.emitSave.subscribe(value => emitted.push(value));
      serviceSpy.modificationData.next([makeLoss('Mod', 'Natural Gas')]);
      component.save();
      expect(emitted[0]).toEqual({
        baseline: [makeLoss('Loss #1', 'Natural Gas')],
        modification: [makeLoss('Mod', 'Natural Gas')],
        energySourceData: { energySourceType: 'Natural Gas', unit: 'MMBtu' },
        opportunityType: Treasure.leakageLoss,
      });
    });

    it('resets inputs and emits cancel', () => {
      createComponent({ inTreasureHunt: true, operatingHours: MOCK_OPERATING_HOURS });
      const emitted: Array<boolean> = [];
      component.emitCancel.subscribe(value => emitted.push(value));
      component.cancel();
      expect(serviceSpy.initDefaultEmptyInputs).toHaveBeenCalled();
      expect(emitted).toEqual([true]);
    });
  });

  describe('destroy', () => {
    it('stops calculating on data changes after destroy', () => {
      createComponent();
      serviceSpy.calculate.calls.reset();
      fixture.destroy();
      serviceSpy.baselineData.next([makeLoss('After')]);
      serviceSpy.modificationData.next([makeLoss('After')]);
      expect(serviceSpy.calculate).not.toHaveBeenCalled();
    });

    it('keeps service data outside treasure hunt', () => {
      createComponent();
      fixture.destroy();
      expect(serviceSpy.baselineData.getValue()).toEqual([makeLoss('Loss #1')]);
    });

    it('clears service data in treasure hunt', () => {
      createComponent({ inTreasureHunt: true, operatingHours: MOCK_OPERATING_HOURS });
      serviceSpy.energySourceType.next('Steam');
      fixture.destroy();
      expect(serviceSpy.baselineData.getValue()).toBeUndefined();
      expect(serviceSpy.modificationData.getValue()).toBeUndefined();
      expect(serviceSpy.energySourceType.getValue()).toBeUndefined();
    });
  });
});
