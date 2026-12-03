import { ComponentFixture, TestBed, fakeAsync, flush } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { SystemAndEquipmentCurveComponent } from './system-and-equipment-curve.component';
import { SettingsDbService } from '../../indexedDb/settings-db.service';
import { SystemAndEquipmentCurveService } from './system-and-equipment-curve.service';
import { CalculatorDbService } from '../../indexedDb/calculator-db.service';
import { CurveDataService } from './curve-data.service';
import { AnalyticsService } from '../../shared/analytics/analytics.service';
import { Settings } from '../../shared/models/settings';
import { Assessment } from '../../shared/models/assessment';
import { Calculator } from '../../shared/models/calculators';

const GLOBAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const INPUT_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;
const MOCK_ASSESSMENT = { id: 7 } as Assessment;

const PUMP_BY_DATA = { id: 'pump-data' } as any;
const PUMP_BY_EQUATION = { id: 'pump-equation' } as any;
const PUMP_EQUIPMENT = { id: 'pump-equipment' } as any;
const FAN_BY_DATA = { id: 'fan-data' } as any;
const FAN_BY_EQUATION = { id: 'fan-equation' } as any;
const FAN_EQUIPMENT = { id: 'fan-equipment' } as any;

type CurveServiceMock = { [key: string]: any };

function makeCurveService(): CurveServiceMock {
  return {
    fanSystemCurveData: new BehaviorSubject(undefined),
    pumpSystemCurveData: new BehaviorSubject(undefined),
    byDataInputs: new BehaviorSubject(undefined),
    byEquationInputs: new BehaviorSubject(undefined),
    equipmentInputs: new BehaviorSubject(undefined),
    systemCurveCollapsed: new BehaviorSubject('closed'),
    equipmentCurveCollapsed: new BehaviorSubject('closed'),
    focusedCalculator: new BehaviorSubject(undefined),
    selectedEquipmentCurveFormView: new BehaviorSubject('Equation'),
    updateGraph: new BehaviorSubject(false),
    fanModificationCollapsed: new BehaviorSubject('closed'),
    pumpModificationCollapsed: new BehaviorSubject('closed'),
    modificationEquipment: new BehaviorSubject(undefined),
    existingInputUnits: 'Imperial',
    pumpByDataInputs: PUMP_BY_DATA,
    pumpByEquationInputs: PUMP_BY_EQUATION,
    pumpEquipmentInputs: PUMP_EQUIPMENT,
    fanByDataInputs: FAN_BY_DATA,
    fanByEquationInputs: FAN_BY_EQUATION,
    fanEquipmentInputs: FAN_EQUIPMENT,
    modificationPowerDataPairs: [],
    baselinePowerDataPairs: [],
    baselineEquipmentCurveDataPairs: [],
    modifiedEquipmentCurveDataPairs: [],
    getMaxFlowRate: jasmine.createSpy('getMaxFlowRate').and.returnValue(0),
    calculateSystemCurveRegressionData: jasmine.createSpy('calculateSystemCurveRegressionData'),
    calculateRegressionByData: jasmine.createSpy('calculateRegressionByData'),
    calculateRegressionByEquation: jasmine.createSpy('calculateRegressionByEquation'),
    setDefaultCoordinatePairIncrement: jasmine.createSpy('setDefaultCoordinatePairIncrement'),
  };
}

function makeCurveDataService(): Partial<CurveDataService> & { [key: string]: any } {
  return {
    generateExample: new BehaviorSubject(false),
    resetForms: new BehaviorSubject(false),
    setExample: jasmine.createSpy('setExample'),
    resetData: jasmine.createSpy('resetData'),
    setAssessmentCalculatorData: jasmine.createSpy('setAssessmentCalculatorData'),
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('SystemAndEquipmentCurveComponent', () => {
  let component: SystemAndEquipmentCurveComponent;
  let fixture: ComponentFixture<SystemAndEquipmentCurveComponent>;
  let curveService: CurveServiceMock;
  let curveDataService: ReturnType<typeof makeCurveDataService>;
  let settingsDbService: { globalSettings: Settings };
  let calculatorDbSpy: jasmine.SpyObj<CalculatorDbService>;
  let analyticsSpy: jasmine.SpyObj<AnalyticsService>;
  let router: { url: string };

  function createComponent(inputs: { equipmentType?: string, settings?: Settings, assessment?: Assessment } = {}): void {
    fixture = TestBed.createComponent(SystemAndEquipmentCurveComponent);
    component = fixture.componentInstance;
    if (inputs.equipmentType) {
      fixture.componentRef.setInput('equipmentType', inputs.equipmentType);
    }
    if (inputs.settings) {
      fixture.componentRef.setInput('settings', inputs.settings);
    }
    if (inputs.assessment) {
      fixture.componentRef.setInput('assessment', inputs.assessment);
    }
    fixture.detectChanges();
  }

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  beforeEach(async () => {
    curveService = makeCurveService();
    curveDataService = makeCurveDataService();
    settingsDbService = { globalSettings: { ...GLOBAL_SETTINGS } };
    calculatorDbSpy = jasmine.createSpyObj('CalculatorDbService', [
      'getByAssessmentId', 'updateWithObservable', 'addWithObservable', 'getAllCalculators', 'setAll',
    ]);
    calculatorDbSpy.updateWithObservable.and.returnValue(of({} as any));
    calculatorDbSpy.addWithObservable.and.returnValue(of({} as any));
    calculatorDbSpy.getAllCalculators.and.returnValue(of([]));
    analyticsSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    router = { url: '/calculators/pump-curve' };

    await TestBed.configureTestingModule({
      declarations: [SystemAndEquipmentCurveComponent],
      providers: [
        { provide: SettingsDbService, useValue: settingsDbService },
        { provide: SystemAndEquipmentCurveService, useValue: curveService },
        { provide: CalculatorDbService, useValue: calculatorDbSpy },
        { provide: CurveDataService, useValue: curveDataService },
        { provide: Router, useValue: router },
        { provide: AnalyticsService, useValue: analyticsSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event', () => {
      createComponent();
      expect(analyticsSpy.sendEvent).toHaveBeenCalledWith('calculator-system-equipment-curve');
    });

    it('derives a pump equipment type and title from the router url', () => {
      router.url = '/calculators/pump-curve';
      createComponent();
      expect(component.equipmentType).toBe('pump');
      expect(component.calculatorTitle).toBe('Pump Curve');
      expect(curveService.focusedCalculator.getValue()).toBe('pump-curve');
    });

    it('derives a fan equipment type and title from the router url', () => {
      router.url = '/calculators/fan-curve';
      createComponent();
      expect(component.equipmentType).toBe('fan');
      expect(component.calculatorTitle).toBe('Fan Curve');
      expect(curveService.focusedCalculator.getValue()).toBe('fan-curve');
    });

    it('keeps an equipment type passed as input', () => {
      router.url = '/calculators/pump-curve';
      createComponent({ equipmentType: 'fan' });
      expect(component.equipmentType).toBe('fan');
    });

    it('opens the equipment curve and closes the system curve', () => {
      createComponent();
      expect(curveService.equipmentCurveCollapsed.getValue()).toBe('open');
      expect(curveService.systemCurveCollapsed.getValue()).toBe('closed');
    });

    it('falls back to global settings when no settings input is given', () => {
      createComponent();
      expect(component.settings).toBe(settingsDbService.globalSettings);
    });

    it('keeps the settings input when given', () => {
      createComponent({ settings: INPUT_SETTINGS });
      expect(component.settings).toBe(INPUT_SETTINGS);
    });

    it('uses the default panel tab from global settings', () => {
      settingsDbService.globalSettings.defaultPanelTab = 'help';
      createComponent();
      expect(component.tabSelect).toBe('help');
    });

    it('defaults to the results tab when no default panel tab is set', () => {
      createComponent();
      expect(component.tabSelect).toBe('results');
    });

    it('loads assessment calculator data when an assessment is given', () => {
      createComponent({ assessment: MOCK_ASSESSMENT });
      expect(curveDataService.setAssessmentCalculatorData).toHaveBeenCalledWith('pump', MOCK_ASSESSMENT);
    });

    it('restores persisted pump inputs when units match', () => {
      createComponent({ equipmentType: 'pump' });
      expect(curveService.byDataInputs.getValue()).toBe(PUMP_BY_DATA);
      expect(curveService.byEquationInputs.getValue()).toBe(PUMP_BY_EQUATION);
      expect(curveService.equipmentInputs.getValue()).toBe(PUMP_EQUIPMENT);
      expect(curveDataService.resetData).not.toHaveBeenCalled();
    });

    it('restores persisted fan inputs when units match', () => {
      createComponent({ equipmentType: 'fan' });
      expect(curveService.byDataInputs.getValue()).toBe(FAN_BY_DATA);
      expect(curveService.byEquationInputs.getValue()).toBe(FAN_BY_EQUATION);
      expect(curveService.equipmentInputs.getValue()).toBe(FAN_EQUIPMENT);
    });

    it('resets data when the persisted units differ from settings', () => {
      createComponent({ equipmentType: 'fan', settings: INPUT_SETTINGS });
      expect(curveDataService.resetData).toHaveBeenCalledWith('fan');
      expect(curveService.byDataInputs.getValue()).toBeUndefined();
    });
  });

  describe('observers', () => {
    beforeEach(() => {
      createComponent({ equipmentType: 'pump' });
      curveService.calculateSystemCurveRegressionData.calls.reset();
      curveService.calculateRegressionByData.calls.reset();
      curveService.calculateRegressionByEquation.calls.reset();
    });

    it('recalculates the system curve when system curve data is emitted', () => {
      curveService.getMaxFlowRate.and.returnValue(500);
      curveService.pumpSystemCurveData.next({} as any);
      expect(curveService.calculateSystemCurveRegressionData).toHaveBeenCalledWith('pump', component.settings, 500);
      expect(component.maxFlowRate).toBe(500);
    });

    it('ignores undefined system curve data', () => {
      curveService.fanSystemCurveData.next(undefined);
      expect(curveService.calculateSystemCurveRegressionData).not.toHaveBeenCalled();
    });

    it('calculates regression by data when the Data form view has inputs', () => {
      curveService.selectedEquipmentCurveFormView.next('Data');
      curveService.byDataInputs.next({ id: 'new' } as any);
      expect(curveService.calculateRegressionByData).toHaveBeenCalledWith('pump', 0, component.settings);
      expect(curveService.calculateRegressionByEquation).not.toHaveBeenCalled();
    });

    it('calculates regression by equation when the Equation form view has inputs', () => {
      curveService.byEquationInputs.next({ id: 'new' } as any);
      expect(curveService.calculateRegressionByEquation).toHaveBeenCalledWith('pump', 0, component.settings);
      expect(curveService.calculateRegressionByData).not.toHaveBeenCalled();
    });

    it('skips regression when there are no equipment inputs', () => {
      curveService.equipmentInputs.next(undefined);
      curveService.byEquationInputs.next({ id: 'new' } as any);
      expect(curveService.calculateRegressionByEquation).not.toHaveBeenCalled();
      expect(curveService.calculateRegressionByData).not.toHaveBeenCalled();
    });

    it('requests a graph update when the max flow is unchanged', () => {
      curveService.updateGraph.next(false);
      curveService.byEquationInputs.next({ id: 'new' } as any);
      expect(curveService.updateGraph.getValue()).toBeTrue();
      expect(curveService.calculateSystemCurveRegressionData).not.toHaveBeenCalled();
    });

    it('recalculates the system curve when the max flow changes', () => {
      curveService.getMaxFlowRate.and.returnValue(900);
      curveService.byEquationInputs.next({ id: 'new' } as any);
      expect(curveService.calculateSystemCurveRegressionData).toHaveBeenCalledWith('pump', component.settings, 900);
    });

    it('updates equipment curves when a form panel is collapsed', () => {
      curveService.equipmentCurveCollapsed.next('closed');
      expect(curveService.calculateRegressionByEquation).toHaveBeenCalled();
    });

    it('does not update equipment curves when a form panel is opened', () => {
      curveService.systemCurveCollapsed.next('open');
      expect(curveService.calculateRegressionByEquation).not.toHaveBeenCalled();
    });
  });

  describe('user actions', () => {
    beforeEach(() => {
      createComponent({ equipmentType: 'fan' });
    });

    it('generates an example for the current equipment type', () => {
      component.btnGenerateExample();
      expect(curveDataService.setExample).toHaveBeenCalledWith(component.settings, 'fan');
      expect(curveDataService.generateExample.getValue()).toBeTrue();
      expect(curveDataService.resetForms.getValue()).toBeFalse();
    });

    it('resets data for the current equipment type', () => {
      curveService.focusedCalculator.next(undefined);
      component.btnResetDefaults();
      expect(curveDataService.resetData).toHaveBeenCalledWith('fan');
      expect(curveService.focusedCalculator.getValue()).toBe('fan-curve');
    });

    it('switches the help panel tab', () => {
      component.setTab('help');
      expect(component.tabSelect).toBe('help');
    });

    it('switches the small screen tab', () => {
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('template visibility', () => {
    it('renders the calculator container and title when settings exist', () => {
      createComponent({ equipmentType: 'pump' });
      expect(query('.calculator-container')).not.toBeNull();
      expect(normalize(query('h3').textContent)).toBe('Pump Curve');
    });

    it('hides the calculator container when settings are missing', () => {
      createComponent({ equipmentType: 'pump' });
      component.settings = undefined;
      fixture.detectChanges();
      expect(query('.calculator-container')).toBeNull();
      component.settings = GLOBAL_SETTINGS;
    });

    it('shows the reset and example buttons for a standalone calculator', () => {
      createComponent();
      const buttons = Array.from(fixture.nativeElement.querySelectorAll('.btn-group button'))
        .map((button: HTMLElement) => normalize(button.textContent));
      expect(buttons).toEqual(['Reset Data', 'Generate Example']);
    });

    it('hides the reset and example buttons for an assessment calculator', () => {
      createComponent({ assessment: MOCK_ASSESSMENT });
      expect(query('.btn-group')).toBeNull();
    });

    it('shows the graph and regression equations on the results tab', () => {
      createComponent();
      expect(query('app-system-and-equipment-curve-graph')).not.toBeNull();
      expect(query('app-regression-equations')).not.toBeNull();
      expect(query('app-system-and-equipment-curve-help')).toBeNull();
    });

    it('shows the help panel on the help tab', () => {
      createComponent();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-system-and-equipment-curve-help')).not.toBeNull();
      expect(query('app-system-and-equipment-curve-graph')).toBeNull();
      expect(query('app-regression-equations')).toBeNull();
    });

    it('shows neither panel for an unknown tab', () => {
      createComponent();
      component.setTab('other');
      fixture.detectChanges();
      expect(query('app-system-and-equipment-curve-help')).toBeNull();
      expect(query('app-system-and-equipment-curve-graph')).toBeNull();
      expect(query('app-regression-equations')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops reacting to service updates after destroy', () => {
      createComponent({ equipmentType: 'pump' });
      curveService.calculateSystemCurveRegressionData.calls.reset();
      curveService.calculateRegressionByEquation.calls.reset();
      fixture.destroy();

      curveService.pumpSystemCurveData.next({} as any);
      curveService.equipmentInputs.next({} as any);
      curveService.byEquationInputs.next({} as any);
      curveService.systemCurveCollapsed.next('closed');

      expect(curveService.calculateSystemCurveRegressionData).not.toHaveBeenCalled();
      expect(curveService.calculateRegressionByEquation).not.toHaveBeenCalled();
    });

    it('stores pump inputs and clears shared state for a standalone pump calculator', () => {
      createComponent({ equipmentType: 'pump' });
      const byData = { id: 'current-data' } as any;
      curveService.byDataInputs.next(byData);
      fixture.destroy();

      expect(curveService.pumpByDataInputs).toBe(byData);
      expect(curveService.pumpModificationCollapsed.getValue()).toBeUndefined();
      expect(curveService.byDataInputs.getValue()).toBeUndefined();
      expect(curveService.byEquationInputs.getValue()).toBeUndefined();
      expect(curveService.equipmentInputs.getValue()).toBeUndefined();
      expect(curveService.baselinePowerDataPairs).toBeUndefined();
      expect(curveService.existingInputUnits).toBe('Imperial');
      expect(curveService.setDefaultCoordinatePairIncrement).toHaveBeenCalled();
    });

    it('stores fan inputs for a standalone fan calculator', () => {
      createComponent({ equipmentType: 'fan' });
      const equipment = { id: 'current-equipment' } as any;
      curveService.equipmentInputs.next(equipment);
      fixture.destroy();

      expect(curveService.fanEquipmentInputs).toBe(equipment);
      expect(curveService.fanModificationCollapsed.getValue()).toBeUndefined();
    });

    it('updates the existing assessment calculator', fakeAsync(() => {
      const existing = { id: 3, assessmentId: 7 } as Calculator;
      calculatorDbSpy.getByAssessmentId.and.returnValue(existing);
      createComponent({ assessment: MOCK_ASSESSMENT });
      fixture.destroy();
      flush();

      expect(calculatorDbSpy.getByAssessmentId).toHaveBeenCalledWith(7);
      expect(calculatorDbSpy.updateWithObservable).toHaveBeenCalledWith(existing);
      expect(existing.systemAndEquipmentCurveData.equipmentCurveFormView).toBe('Equation');
      expect(calculatorDbSpy.addWithObservable).not.toHaveBeenCalled();
      expect(calculatorDbSpy.setAll).toHaveBeenCalledWith([]);
    }));

    it('adds a new assessment calculator when none exists', fakeAsync(() => {
      calculatorDbSpy.getByAssessmentId.and.returnValue(undefined);
      createComponent({ assessment: MOCK_ASSESSMENT });
      fixture.destroy();
      flush();

      const added = calculatorDbSpy.addWithObservable.calls.mostRecent().args[0];
      expect(added.assessmentId).toBe(7);
      expect(calculatorDbSpy.updateWithObservable).not.toHaveBeenCalled();
      expect(calculatorDbSpy.setAll).toHaveBeenCalledWith([]);
    }));
  });
});
