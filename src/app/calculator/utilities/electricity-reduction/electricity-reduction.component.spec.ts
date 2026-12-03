import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ElectricityReductionComponent } from './electricity-reduction.component';
import { ElectricityReductionService } from './electricity-reduction.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Settings } from '../../../shared/models/settings';
import { OperatingHours } from '../../../shared/models/operations';
import { ElectricityReductionData, ElectricityReductionResults } from '../../../shared/models/standalone';
import { Treasure } from '../../../shared/models/treasure-hunt';

const SETTINGS = { unitsOfMeasure: 'Imperial', electricityCost: 0.1 } as Settings;
const GLOBAL_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;
const RESULTS: ElectricityReductionResults = {
  baselineResults: { energyUse: 100, energyCost: 10, power: 5 },
  modificationResults: { energyUse: 50, energyCost: 5, power: 2 },
  annualEnergySavings: 50,
  annualCostSavings: 5,
};

function makeData(name: string, userSelectedHP: boolean = true): ElectricityReductionData {
  return {
    name,
    operatingHours: 8760,
    electricityCost: 0.12,
    measurementMethod: 0,
    multimeterData: { numberOfPhases: 3, supplyVoltage: 0, averageCurrent: 0, powerFactor: 0.85 },
    nameplateData: { ratedMotorPower: 200, variableSpeedMotor: true, operationalFrequency: 50, lineFrequency: 60, motorAndDriveEfficiency: 100, loadFactor: 10 },
    powerMeterData: { power: 50 },
    otherMethodData: { energy: 400000 },
    units: 1,
    userSelectedHP,
  };
}

function makeService(baselineData?: Array<ElectricityReductionData>, modificationData?: Array<ElectricityReductionData>): jasmine.SpyObj<ElectricityReductionService> {
  const service = jasmine.createSpyObj<ElectricityReductionService>('ElectricityReductionService',
    ['initObject', 'getResults', 'checkWarnings', 'generateExample']);
  service.baselineData = baselineData;
  service.modificationData = modificationData;
  service.initObject.and.callFake((index: number) => makeData('Equipment #' + (index + 1)));
  service.getResults.and.returnValue(RESULTS);
  service.generateExample.and.callFake((settings: Settings, isBaseline: boolean) => makeData(isBaseline ? 'Example Baseline' : 'Example Modification'));
  return service;
}

describe('ElectricityReductionComponent', () => {
  let component: ElectricityReductionComponent;
  let fixture: ComponentFixture<ElectricityReductionComponent>;
  let service: jasmine.SpyObj<ElectricityReductionService>;
  let analyticsService: jasmine.SpyObj<AnalyticsService>;
  let settingsDbService: Partial<SettingsDbService>;

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  function panels(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.calculator-panel-container'));
  }

  function baselinePanel(): HTMLElement {
    return panels()[0];
  }

  function modificationPanel(): HTMLElement {
    return panels()[1];
  }

  async function setup(baselineData?: Array<ElectricityReductionData>, modificationData?: Array<ElectricityReductionData>,
    inputs: { [key: string]: any } = { settings: SETTINGS }) {
    service = makeService(baselineData, modificationData);
    await TestBed.configureTestingModule({
      declarations: [ElectricityReductionComponent],
      providers: [
        { provide: SettingsDbService, useValue: settingsDbService },
        { provide: AnalyticsService, useValue: analyticsService },
        { provide: ElectricityReductionService, useValue: service },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(ElectricityReductionComponent);
    component = fixture.componentInstance;
    Object.keys(inputs).forEach(key => fixture.componentRef.setInput(key, inputs[key]));
    fixture.detectChanges();
  }

  beforeEach(() => {
    analyticsService = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbService = { globalSettings: { ...GLOBAL_SETTINGS } };
  });

  describe('initialization', () => {
    it('sends the analytics event', async () => {
      await setup();
      expect(analyticsService.sendEvent).toHaveBeenCalledWith('calculator-UTIL-electricity-reduction');
    });

    it('creates one default baseline equipment when the service has no data', async () => {
      const operatingHours = { hoursPerYear: 4000 } as OperatingHours;
      await setup(undefined, undefined, { settings: SETTINGS, operatingHours });
      expect(service.initObject).toHaveBeenCalledWith(0, SETTINGS, operatingHours);
      expect(component.baselineData.length).toBe(1);
      expect(component.modificationExists).toBeFalse();
    });

    it('reuses baseline and modification data held by the service', async () => {
      const baseline = [makeData('B1')];
      const modification = [makeData('M1')];
      await setup(baseline, modification);
      expect(component.baselineData).toBe(baseline);
      expect(component.modificationData).toBe(modification);
      expect(component.modificationExists).toBeTrue();
      expect(service.initObject).not.toHaveBeenCalled();
    });

    it('does not flag a modification when the stored modification list is empty', async () => {
      await setup([makeData('B1')], []);
      expect(component.modificationExists).toBeFalse();
    });

    it('calculates results on init', async () => {
      await setup([makeData('B1')]);
      expect(service.getResults).toHaveBeenCalledWith(SETTINGS, component.baselineData, undefined);
      expect(component.electricityReductionResults).toBe(RESULTS);
    });

    it('falls back to global settings when none are provided', async () => {
      await setup(undefined, undefined, {});
      expect(component.settings).toBe(settingsDbService.globalSettings);
    });

    it('uses the default panel tab from global settings', async () => {
      settingsDbService.globalSettings.defaultPanelTab = 'help';
      await setup();
      expect(component.tabSelect).toBe('help');
    });
  });

  describe('template visibility: treasure hunt header', () => {
    it('hides the save/cancel actions outside treasure hunt', async () => {
      await setup();
      expect(query('.treasure-hunt-help')).toBeNull();
      expect(query('.fa-save')).toBeNull();
      expect(query('.fa-times')).toBeNull();
    });

    it('shows the save/cancel actions in treasure hunt', async () => {
      await setup(undefined, undefined, { settings: SETTINGS, inTreasureHunt: true });
      expect(query('.treasure-hunt-help')).not.toBeNull();
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-times')).not.toBeNull();
    });
  });

  describe('template visibility: baseline equipment', () => {
    it('renders one form per baseline equipment', async () => {
      await setup([makeData('B1'), makeData('B2'), makeData('B3')]);
      expect(baselinePanel().querySelectorAll('app-electricity-reduction-form').length).toBe(3);
    });

    it('renders no forms when the baseline list is empty', async () => {
      await setup([makeData('B1')]);
      component.baselineData = [];
      fixture.detectChanges();
      expect(baselinePanel().querySelectorAll('app-electricity-reduction-form').length).toBe(0);
    });

    it('adds a form when equipment is added', async () => {
      await setup([makeData('B1')]);
      component.addBaselineEquipment();
      fixture.detectChanges();
      expect(service.initObject).toHaveBeenCalledWith(1, SETTINGS, undefined);
      expect(baselinePanel().querySelectorAll('app-electricity-reduction-form').length).toBe(2);
    });

    it('keeps the DOM node of the remaining equipment when the first is removed', async () => {
      await setup([makeData('B1'), makeData('B2')]);
      const secondForm = baselinePanel().querySelectorAll('app-electricity-reduction-form')[1];
      component.removeBaselineEquipment(0);
      fixture.detectChanges();
      const forms = baselinePanel().querySelectorAll('app-electricity-reduction-form');
      expect(forms.length).toBe(1);
      expect(forms[0]).toBe(secondForm);
      expect(component.baselineData[0].name).toBe('B2');
    });
  });

  describe('template visibility: modification', () => {
    it('shows the add-modification prompt when no modification exists', async () => {
      await setup([makeData('B1')]);
      expect(modificationPanel().querySelector('.no-data')).not.toBeNull();
      expect(modificationPanel().querySelector('.add-fixture')).toBeNull();
      expect(modificationPanel().querySelectorAll('app-electricity-reduction-form').length).toBe(0);
    });

    it('renders modification forms and hides the prompt when a modification exists', async () => {
      await setup([makeData('B1')], [makeData('M1'), makeData('M2')]);
      expect(modificationPanel().querySelector('.no-data')).toBeNull();
      expect(modificationPanel().querySelector('.add-fixture')).not.toBeNull();
      expect(modificationPanel().querySelectorAll('app-electricity-reduction-form').length).toBe(2);
    });

    it('keeps the DOM node of the remaining modification when the first is removed', async () => {
      await setup([makeData('B1')], [makeData('M1'), makeData('M2')]);
      const secondForm = modificationPanel().querySelectorAll('app-electricity-reduction-form')[1];
      component.removeModificationEquipment(0);
      fixture.detectChanges();
      const forms = modificationPanel().querySelectorAll('app-electricity-reduction-form');
      expect(forms.length).toBe(1);
      expect(forms[0]).toBe(secondForm);
    });

    it('returns to the prompt when the last modification is removed', async () => {
      await setup([makeData('B1')], [makeData('M1')]);
      component.removeModificationEquipment(0);
      fixture.detectChanges();
      expect(component.modificationExists).toBeFalse();
      expect(modificationPanel().querySelector('.no-data')).not.toBeNull();
      expect(modificationPanel().querySelectorAll('app-electricity-reduction-form').length).toBe(0);
    });
  });

  describe('template visibility: results and help tabs', () => {
    it('shows results by default', async () => {
      await setup();
      expect(query('app-electricity-reduction-results')).not.toBeNull();
      expect(query('app-electricity-reduction-help')).toBeNull();
    });

    it('shows help when the help tab is selected', async () => {
      await setup();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-electricity-reduction-results')).toBeNull();
      expect(query('app-electricity-reduction-help')).not.toBeNull();
    });

    it('shows neither panel for an unknown tab', async () => {
      await setup();
      component.setTab('other');
      fixture.detectChanges();
      expect(query('app-electricity-reduction-results')).toBeNull();
      expect(query('app-electricity-reduction-help')).toBeNull();
    });
  });

  describe('user actions', () => {
    it('creates a modification copied from the baseline and selects it', async () => {
      await setup([makeData('B1')]);
      component.createModification();
      fixture.detectChanges();
      expect(component.modificationData).toEqual(component.baselineData);
      expect(component.modificationData).not.toBe(component.baselineData);
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeFalse();
      expect(modificationPanel().querySelectorAll('app-electricity-reduction-form').length).toBe(1);
    });

    it('adds modification equipment', async () => {
      await setup([makeData('B1')], [makeData('M1')]);
      component.addModificationEquipment();
      fixture.detectChanges();
      expect(service.initObject).toHaveBeenCalledWith(1, SETTINGS, undefined);
      expect(modificationPanel().querySelectorAll('app-electricity-reduction-form').length).toBe(2);
    });

    it('updates baseline data, stores it on the service, checks warnings and recalculates', async () => {
      await setup([makeData('B1')], [makeData('M1')]);
      service.checkWarnings.and.returnValue('warn');
      service.getResults.calls.reset();
      const updated = { ...makeData('Renamed'), operatingHours: 100 };
      component.updateBaselineData(updated, 0);
      expect(component.baselineData[0].name).toBe('Renamed');
      expect(component.baselineData[0].operatingHours).toBe(100);
      expect(service.baselineData).toBe(component.baselineData);
      expect(service.checkWarnings).toHaveBeenCalledWith(0);
      expect(component.warningMessage).toBe('warn');
      expect(service.getResults).toHaveBeenCalled();
    });

    it('updates modification data, stores it on the service, checks warnings and recalculates', async () => {
      await setup([makeData('B1')], [makeData('M1')]);
      service.checkWarnings.and.returnValue(null);
      service.getResults.calls.reset();
      component.updateModificationData({ ...makeData('Mod'), units: 4 }, 0);
      expect(component.modificationData[0].name).toBe('Mod');
      expect(component.modificationData[0].units).toBe(4);
      expect(service.modificationData).toBe(component.modificationData);
      expect(component.warningMessage).toBeNull();
      expect(service.getResults).toHaveBeenCalled();
    });

    it('resets data and clears the modification', async () => {
      await setup([makeData('B1'), makeData('B2')], [makeData('M1')]);
      component.btnResetData();
      fixture.detectChanges();
      expect(component.baselineData.length).toBe(1);
      expect(component.modificationData.length).toBe(0);
      expect(component.modificationExists).toBeFalse();
      expect(modificationPanel().querySelector('.no-data')).not.toBeNull();
    });

    it('generates example data for baseline and modification', async () => {
      await setup([makeData('B1')]);
      service.getResults.calls.reset();
      component.btnGenerateExample();
      fixture.detectChanges();
      expect(service.generateExample).toHaveBeenCalledWith(SETTINGS, true);
      expect(service.generateExample).toHaveBeenCalledWith(SETTINGS, false);
      expect(component.baselineData[0].name).toBe('Example Baseline');
      expect(component.modificationData[0].name).toBe('Example Modification');
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeTrue();
      expect(service.getResults).toHaveBeenCalled();
      expect(modificationPanel().querySelectorAll('app-electricity-reduction-form').length).toBe(1);
    });

    it('emits the save payload', async () => {
      await setup([makeData('B1')], [makeData('M1')]);
      const saveSpy = jasmine.createSpy('save');
      component.emitSave.subscribe(saveSpy);
      component.save();
      expect(saveSpy).toHaveBeenCalledWith({
        baseline: component.baselineData,
        modification: component.modificationData,
        opportunityType: Treasure.electricityReduction,
      });
    });

    it('emits cancel', async () => {
      await setup();
      const cancelSpy = jasmine.createSpy('cancel');
      component.emitCancel.subscribe(cancelSpy);
      component.cancel();
      expect(cancelSpy).toHaveBeenCalledWith(true);
    });

    const tabCases = [
      { tab: 'baseline', baselineSelected: true },
      { tab: 'modification', baselineSelected: false },
    ];
    tabCases.forEach(({ tab, baselineSelected }) => {
      it(`selects the ${tab} panel from the small screen tab`, async () => {
        await setup();
        component.baselineSelected = !baselineSelected;
        component.setSmallScreenTab(tab);
        expect(component.smallScreenTab).toBe(tab);
        expect(component.baselineSelected).toBe(baselineSelected);
      });
    });
  });

  describe('destroy', () => {
    it('stores data on the service outside treasure hunt', async () => {
      await setup([makeData('B1')], [makeData('M1')]);
      const baseline = [makeData('New')];
      component.baselineData = baseline;
      fixture.destroy();
      expect(service.baselineData).toBe(baseline);
      expect(service.modificationData).toBe(component.modificationData);
    });

    it('clears service data in treasure hunt', async () => {
      await setup([makeData('B1')], [makeData('M1')], { settings: SETTINGS, inTreasureHunt: true });
      fixture.destroy();
      expect(service.baselineData).toBeUndefined();
      expect(service.modificationData).toBeUndefined();
    });
  });
});
