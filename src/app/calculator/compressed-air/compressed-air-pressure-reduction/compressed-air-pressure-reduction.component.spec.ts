import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { UntypedFormBuilder } from '@angular/forms';
import { CompressedAirPressureReductionComponent } from './compressed-air-pressure-reduction.component';
import { CompressedAirPressureReductionService } from './compressed-air-pressure-reduction.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { CalculatorDbService } from '../../../indexedDb/calculator-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { CompressedAirSuiteApiService } from '../../../tools-suite-api/compressed-air-suite-api.service';
import { Settings } from '../../../shared/models/settings';
import { CompressedAirPressureReductionData } from '../../../shared/models/standalone';
import { Treasure } from '../../../shared/models/treasure-hunt';
import { Assessment } from '../../../shared/models/assessment';
import { Calculator } from '../../../shared/models/calculators';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial', electricityCost: 0.1 } as Settings;

function makeData(name: string, isBaseline: boolean = true): CompressedAirPressureReductionData {
  return {
    name: name,
    isBaseline: isBaseline,
    powerType: 'Measured',
    hoursPerYear: 8760,
    electricityCost: 0.066,
    compressorPower: 200,
    pressure: 100,
    proposedPressure: 90,
    pressureRated: 100,
    atmosphericPressure: 14.7
  };
}

describe('CompressedAirPressureReductionComponent', () => {
  let component: CompressedAirPressureReductionComponent;
  let fixture: ComponentFixture<CompressedAirPressureReductionComponent>;
  let service: CompressedAirPressureReductionService;
  let suiteApiSpy: jasmine.SpyObj<CompressedAirSuiteApiService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let calculatorDbServiceSpy: jasmine.SpyObj<CalculatorDbService>;
  let settingsDbServiceMock: Partial<SettingsDbService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function baselineForms(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.baseline app-compressed-air-pressure-reduction-form'));
  }

  function modificationForms(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll(
      '.calculator-panel-container.modification:not(.baseline) app-compressed-air-pressure-reduction-form'));
  }

  function modificationPanel(): HTMLElement {
    return query('.calculator-panel-container.modification:not(.baseline)');
  }

  function createComponent(inputs: { [key: string]: any } = { settings: MOCK_SETTINGS }): void {
    fixture = TestBed.createComponent(CompressedAirPressureReductionComponent);
    component = fixture.componentInstance;
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    suiteApiSpy = jasmine.createSpyObj('CompressedAirSuiteApiService', ['compressedAirPressureReduction']);
    suiteApiSpy.compressedAirPressureReduction.and.returnValue({ energyUse: 1000, energyCost: 100 });
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    calculatorDbServiceSpy = jasmine.createSpyObj('CalculatorDbService', ['getByAssessmentId', 'saveAssessmentCalculator']);
    calculatorDbServiceSpy.saveAssessmentCalculator.and.returnValue(Promise.resolve());
    settingsDbServiceMock = { globalSettings: { ...MOCK_SETTINGS } as Settings };

    await TestBed.configureTestingModule({
      declarations: [CompressedAirPressureReductionComponent],
      providers: [
        CompressedAirPressureReductionService,
        ConvertUnitsService,
        UntypedFormBuilder,
        { provide: CompressedAirSuiteApiService, useValue: suiteApiSpy },
        { provide: SettingsDbService, useValue: settingsDbServiceMock },
        { provide: CalculatorDbService, useValue: calculatorDbServiceSpy },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    service = TestBed.inject(CompressedAirPressureReductionService);
  });

  describe('initialization', () => {
    it('sends the analytics event and clears the saving flag', () => {
      calculatorDbServiceSpy.isSaving = true;
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-CA-pressure-reduction');
      expect(calculatorDbServiceSpy.isSaving).toBeFalse();
    });

    it('creates one default baseline item when the service has no data', () => {
      createComponent();
      expect(component.baselineData.length).toBe(1);
      expect(component.baselineData[0].name).toBe('Equipment #1');
      expect(component.modificationExists).toBeFalse();
    });

    it('restores saved baseline and modification data from the service', () => {
      service.baselineData = [makeData('A')];
      service.modificationData = [makeData('A mod', false)];
      createComponent();
      expect(component.baselineData).toBe(service.baselineData);
      expect(component.modificationData).toBe(service.modificationData);
      expect(component.modificationExists).toBeTrue();
    });

    it('does not mark a modification for empty saved modification data', () => {
      service.modificationData = [];
      createComponent();
      expect(component.modificationExists).toBeFalse();
    });

    it('falls back to global settings when no settings input is given', () => {
      createComponent({});
      expect(component.settings).toBe(settingsDbServiceMock.globalSettings);
    });

    it('uses the global default panel tab when set', () => {
      settingsDbServiceMock.globalSettings.defaultPanelTab = 'help';
      createComponent();
      expect(component.tabSelect).toBe('help');
    });

    it('calculates results on init', () => {
      createComponent();
      expect(component.compressedAirPressureReductionResults.baselineResults).toEqual({ energyUse: 1000, energyCost: 100 });
    });

    it('loads saved calculator data for an assessment', () => {
      const assessment = { id: 7 } as Assessment;
      const calculator = {
        assessmentId: 7,
        compressedAirPressureReduction: { baselineData: [makeData('Saved')], modificationData: [makeData('Saved mod', false)] }
      } as Calculator;
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue(calculator);
      createComponent({ settings: MOCK_SETTINGS, assessment: assessment });
      expect(calculatorDbServiceSpy.getByAssessmentId).toHaveBeenCalledWith(7);
      expect(component.baselineData[0].name).toBe('Saved');
      expect(component.modificationExists).toBeTrue();
      expect(calculatorDbServiceSpy.saveAssessmentCalculator).toHaveBeenCalledWith(assessment, calculator);
    });

    it('creates and saves a new calculator when the assessment has none', () => {
      const assessment = { id: 8 } as Assessment;
      calculatorDbServiceSpy.getByAssessmentId.and.returnValue(undefined);
      createComponent({ settings: MOCK_SETTINGS, assessment: assessment });
      const saved = calculatorDbServiceSpy.saveAssessmentCalculator.calls.mostRecent().args[1];
      expect(saved.assessmentId).toBe(8);
    });
  });

  describe('user actions', () => {
    beforeEach(() => createComponent());

    it('adds a baseline item and recalculates', () => {
      suiteApiSpy.compressedAirPressureReduction.calls.reset();
      component.addBaselineEquipment();
      expect(component.baselineData.length).toBe(2);
      expect(component.baselineData[1].name).toBe('Equipment #2');
      expect(suiteApiSpy.compressedAirPressureReduction).toHaveBeenCalled();
    });

    it('also adds a modification item when a modification exists', () => {
      component.createModification();
      component.addBaselineEquipment();
      expect(component.modificationData.length).toBe(2);
      expect(component.modificationData[1].isBaseline).toBeFalse();
    });

    it('removes a baseline item and its modification, clearing the modification when empty', () => {
      component.createModification();
      component.removeBaselineEquipment(0);
      expect(component.baselineData.length).toBe(0);
      expect(component.modificationData.length).toBe(0);
      expect(component.modificationExists).toBeFalse();
    });

    it('creates a modification copied from the baseline and selects it', () => {
      component.createModification();
      expect(component.modificationExists).toBeTrue();
      expect(component.modificationData[0].name).toBe(component.baselineData[0].name);
      expect(component.modificationData[0]).not.toBe(component.baselineData[0]);
      expect(component.modificationData[0].isBaseline).toBeFalse();
      expect(component.baselineSelected).toBeFalse();
    });

    it('updates baseline data and copies shared fields to the modification', () => {
      component.createModification();
      const updated = { ...makeData('Renamed'), compressorPower: 321, pressure: 111 };
      component.updateBaselineData(updated, 0);
      expect(component.baselineData[0].name).toBe('Renamed');
      expect(component.modificationData[0].compressorPower).toBe(321);
      expect(component.modificationData[0].pressure).toBe(111);
    });

    it('updates modification data without touching the baseline', () => {
      component.createModification();
      component.updateModificationData({ ...makeData('Mod', false), proposedPressure: 70 }, 0);
      expect(component.modificationData[0].proposedPressure).toBe(70);
      expect(component.baselineData[0].name).toBe('Equipment #1');
    });

    it('resets data to one default baseline and no modification', () => {
      component.createModification();
      component.addBaselineEquipment();
      component.btnResetData();
      expect(component.baselineData.length).toBe(1);
      expect(component.modificationData).toEqual([]);
      expect(component.modificationExists).toBeFalse();
    });

    it('generates example baseline and modification data', () => {
      component.btnGenerateExample();
      expect(component.baselineData[0].compressorPower).toBe(200);
      expect(component.modificationData[0].isBaseline).toBeFalse();
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeTrue();
    });

    it('emits the treasure hunt payload on save', () => {
      const spy = jasmine.createSpy('save');
      component.emitSave.subscribe(spy);
      component.save();
      expect(spy).toHaveBeenCalledWith({
        baseline: component.baselineData,
        modification: component.modificationData,
        opportunityType: Treasure.compressedAirPressure
      });
    });

    it('emits on cancel', () => {
      const spy = jasmine.createSpy('cancel');
      component.emitCancel.subscribe(spy);
      component.cancel();
      expect(spy).toHaveBeenCalledWith(true);
    });

    it('selects baseline or modification from the small screen tabs', () => {
      component.setSmallScreenTab('modification');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('baseline');
      expect(component.baselineSelected).toBeTrue();
      component.setSmallScreenTab('details');
      expect(component.baselineSelected).toBeTrue();
    });
  });

  describe('template visibility', () => {
    it('hides the treasure hunt actions outside treasure hunt', () => {
      createComponent();
      expect(query('.fa-save')).toBeNull();
      expect(query('.treasure-hunt-help')).toBeNull();
    });

    it('shows the treasure hunt actions in treasure hunt', () => {
      createComponent({ settings: MOCK_SETTINGS, inTreasureHunt: true });
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-times')).not.toBeNull();
      expect(query('.treasure-hunt-help')).not.toBeNull();
    });

    it('renders one baseline form per baseline item', () => {
      createComponent();
      component.addBaselineEquipment();
      fixture.detectChanges();
      expect(baselineForms().length).toBe(2);
    });

    it('shows the add-modification prompt and no modification forms without a modification', () => {
      createComponent();
      expect(modificationPanel().querySelector('.no-data')).not.toBeNull();
      expect(modificationForms().length).toBe(0);
    });

    it('shows modification forms and hides the prompt with a modification', () => {
      createComponent();
      component.createModification();
      fixture.detectChanges();
      expect(modificationPanel().querySelector('.no-data')).toBeNull();
      expect(modificationForms().length).toBe(1);
      expect(modificationPanel().querySelectorAll('h3').length).toBe(1);
    });

    it('shows the results panel and hides help on the results tab', () => {
      createComponent();
      component.setTab('results');
      fixture.detectChanges();
      expect(query('app-compressed-air-pressure-reduction-results')).not.toBeNull();
      expect(query('app-compressed-air-pressure-reduction-help')).toBeNull();
    });

    it('shows the help panel and hides results on the help tab', () => {
      createComponent();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-compressed-air-pressure-reduction-help')).not.toBeNull();
      expect(query('app-compressed-air-pressure-reduction-results')).toBeNull();
    });
  });

  describe('list tracking', () => {
    it('keeps the remaining baseline form element when the first item is removed', () => {
      createComponent();
      component.addBaselineEquipment();
      fixture.detectChanges();
      const second = baselineForms()[1];
      component.removeBaselineEquipment(0);
      fixture.detectChanges();
      expect(baselineForms().length).toBe(1);
      expect(baselineForms()[0]).toBe(second);
    });

    it('keeps the remaining modification form element when the first item is removed', () => {
      createComponent();
      component.addBaselineEquipment();
      component.createModification();
      fixture.detectChanges();
      const second = modificationForms()[1];
      component.removeBaselineEquipment(0);
      fixture.detectChanges();
      expect(modificationForms().length).toBe(1);
      expect(modificationForms()[0]).toBe(second);
    });
  });

  describe('destroy', () => {
    it('stores the data on the service outside treasure hunt', () => {
      createComponent();
      component.createModification();
      const baseline = component.baselineData;
      const modification = component.modificationData;
      fixture.destroy();
      expect(service.baselineData).toBe(baseline);
      expect(service.modificationData).toBe(modification);
    });

    it('clears the service data in treasure hunt', () => {
      createComponent({ settings: MOCK_SETTINGS, inTreasureHunt: true });
      component.createModification();
      fixture.destroy();
      expect(service.baselineData).toBeUndefined();
      expect(service.modificationData).toBeUndefined();
    });
  });
});
