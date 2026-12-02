import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { NaturalGasReductionComponent } from './natural-gas-reduction.component';
import { NaturalGasReductionService } from './natural-gas-reduction.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { NaturalGasReductionData, NaturalGasReductionResults } from '../../../shared/models/standalone';
import { Settings } from '../../../shared/models/settings';
import { OperatingHours } from '../../../shared/models/operations';
import { Treasure } from '../../../shared/models/treasure-hunt';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial', defaultPanelTab: 'results', energyResultUnit: 'MMBtu' } as Settings;
const MOCK_OPERATING_HOURS = { hoursPerYear: 5000 } as OperatingHours;

function makeEquipmentData(index: number, overrides: Partial<NaturalGasReductionData> = {}): NaturalGasReductionData {
  return {
    name: 'Equipment #' + (index + 1),
    operatingHours: 8760,
    fuelCost: 0.12,
    measurementMethod: 0,
    flowMeterMethodData: { flowRate: 5 },
    otherMethodData: { consumption: 89900 },
    airMassFlowData: {
      isNameplate: true,
      airMassFlowMeasuredData: { areaOfDuct: 5, airVelocity: 10 },
      airMassFlowNameplateData: { airFlow: 50 },
      inletTemperature: 25,
      outletTemperature: 40,
      systemEfficiency: 80,
    },
    waterMassFlowData: { waterFlow: 25, inletTemperature: 25, outletTemperature: 40, systemEfficiency: 80 },
    units: 1,
    ...overrides,
  };
}

function makeResults(annualEnergySavings: number = 0): NaturalGasReductionResults {
  const emptyResult = { energyUse: 0, energyCost: 0, heatFlow: 0, totalFlow: 0 };
  return {
    baselineResults: emptyResult,
    modificationResults: emptyResult,
    annualEnergySavings: annualEnergySavings,
    annualCostSavings: 0,
  };
}

describe('NaturalGasReductionComponent', () => {
  let component: NaturalGasReductionComponent;
  let fixture: ComponentFixture<NaturalGasReductionComponent>;
  let serviceSpy: jasmine.SpyObj<NaturalGasReductionService>;
  let settingsDbServiceSpy: jasmine.SpyObj<SettingsDbService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getPanels(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.calculator-panel-container'));
  }

  function getBaselineForms(): Array<HTMLElement> {
    return Array.from(getPanels()[0].querySelectorAll('app-natural-gas-reduction-form'));
  }

  function getModificationForms(): Array<HTMLElement> {
    return Array.from(getPanels()[1].querySelectorAll('app-natural-gas-reduction-form'));
  }

  function getAddModificationButton(): HTMLElement | null {
    return Array.from(getPanels()[1].querySelectorAll('button'))
      .find((button: HTMLElement) => button.textContent.includes('Add Modified')) as HTMLElement ?? null;
  }

  function createComponent(inputs: { inTreasureHunt?: boolean, operatingHours?: OperatingHours, settings?: Settings } = {}): void {
    fixture = TestBed.createComponent(NaturalGasReductionComponent);
    component = fixture.componentInstance;
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    if (inputs.operatingHours !== undefined) {
      fixture.componentRef.setInput('operatingHours', inputs.operatingHours);
    }
    if (inputs.settings !== undefined) {
      fixture.componentRef.setInput('settings', inputs.settings);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('NaturalGasReductionService', ['initObject', 'getResults', 'generateExample']);
    serviceSpy.baselineData = undefined;
    serviceSpy.modificationData = undefined;
    serviceSpy.initObject.and.callFake((index: number) => makeEquipmentData(index));
    serviceSpy.getResults.and.returnValue(makeResults());
    serviceSpy.generateExample.and.callFake((settings: Settings, isBaseline: boolean) =>
      makeEquipmentData(0, { name: isBaseline ? 'Example Baseline' : 'Example Modification' }));

    settingsDbServiceSpy = jasmine.createSpyObj('SettingsDbService', [], { globalSettings: MOCK_SETTINGS });
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);

    await TestBed.configureTestingModule({
      declarations: [NaturalGasReductionComponent],
      providers: [
        { provide: NaturalGasReductionService, useValue: serviceSpy },
        { provide: SettingsDbService, useValue: settingsDbServiceSpy },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    beforeEach(() => {
      createComponent({ operatingHours: MOCK_OPERATING_HOURS });
    });

    it('creates the component', () => {
      expect(component).toBeTruthy();
    });

    it('sends the analytics event', () => {
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-UTIL-natural-gas-reduction');
    });

    it('uses the global default panel tab and settings', () => {
      expect(component.tabSelect).toBe('results');
      expect(component.settings).toBe(MOCK_SETTINGS);
    });

    it('creates a single baseline equipment from the settings and operating hours when the service has no data', () => {
      expect(serviceSpy.initObject).toHaveBeenCalledWith(0, MOCK_SETTINGS, MOCK_OPERATING_HOURS);
      expect(component.baselineData).toEqual([makeEquipmentData(0)]);
      expect(component.modificationExists).toBeFalse();
    });

    it('calculates results for the initial data', () => {
      expect(serviceSpy.getResults).toHaveBeenCalledWith(MOCK_SETTINGS, component.baselineData, undefined);
      expect(component.naturalGasReductionResults).toEqual(makeResults());
    });
  });

  describe('initialization with settings input', () => {
    it('keeps the settings passed as input instead of the global settings', () => {
      const metricSettings = { unitsOfMeasure: 'Metric' } as Settings;
      createComponent({ settings: metricSettings });
      expect(component.settings).toBe(metricSettings);
    });
  });

  describe('initialization from saved service data', () => {
    it('restores baseline and modification from the service', () => {
      const baseline = [makeEquipmentData(0)];
      const modification = [makeEquipmentData(0, { name: 'Saved Mod' })];
      serviceSpy.baselineData = baseline;
      serviceSpy.modificationData = modification;
      createComponent();
      expect(component.baselineData).toBe(baseline);
      expect(component.modificationData).toBe(modification);
      expect(component.modificationExists).toBeTrue();
    });

    it('does not mark a modification as existing when the saved modification list is empty', () => {
      serviceSpy.modificationData = [];
      createComponent();
      expect(component.modificationExists).toBeFalse();
    });
  });

  describe('user actions', () => {
    beforeEach(() => {
      createComponent({ operatingHours: MOCK_OPERATING_HOURS });
    });

    it('addBaselineEquipment appends equipment and recalculates', () => {
      serviceSpy.getResults.calls.reset();
      component.addBaselineEquipment();
      expect(serviceSpy.initObject).toHaveBeenCalledWith(1, MOCK_SETTINGS, MOCK_OPERATING_HOURS);
      expect(component.baselineData.length).toBe(2);
      expect(serviceSpy.getResults).toHaveBeenCalled();
    });

    it('removeBaselineEquipment removes the equipment at the index', () => {
      component.addBaselineEquipment();
      component.removeBaselineEquipment(0);
      expect(component.baselineData).toEqual([makeEquipmentData(1)]);
    });

    it('createModification copies the baseline and selects the modification', () => {
      component.createModification();
      expect(component.modificationData).toEqual(component.baselineData);
      expect(component.modificationData).not.toBe(component.baselineData);
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeFalse();
    });

    it('addModificationEquipment appends modification equipment', () => {
      component.createModification();
      component.addModificationEquipment();
      expect(component.modificationData.length).toBe(2);
    });

    it('removeModificationEquipment clears modificationExists when the last modification is removed', () => {
      component.createModification();
      component.removeModificationEquipment(0);
      expect(component.modificationExists).toBeFalse();
    });

    it('removeModificationEquipment keeps modificationExists while modifications remain', () => {
      component.createModification();
      component.addModificationEquipment();
      component.removeModificationEquipment(0);
      expect(component.modificationExists).toBeTrue();
    });

    it('btnResetData restores a single baseline equipment and removes the modification', () => {
      component.addBaselineEquipment();
      component.createModification();
      component.btnResetData();
      expect(component.baselineData).toEqual([makeEquipmentData(0)]);
      expect(component.modificationData).toEqual([]);
      expect(component.modificationExists).toBeFalse();
    });

    it('btnGenerateExample loads the example baseline and modification into the component and service', () => {
      component.setModificationSelected();
      component.btnGenerateExample();
      expect(serviceSpy.generateExample).toHaveBeenCalledWith(MOCK_SETTINGS, true);
      expect(serviceSpy.generateExample).toHaveBeenCalledWith(MOCK_SETTINGS, false);
      expect(component.baselineData[0].name).toBe('Example Baseline');
      expect(component.modificationData[0].name).toBe('Example Modification');
      expect(serviceSpy.baselineData).toBe(component.baselineData);
      expect(serviceSpy.modificationData).toBe(component.modificationData);
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeTrue();
    });

    it('setTab and changeField update the selected tab and current field', () => {
      component.setTab('help');
      component.changeField('fuelCost');
      expect(component.tabSelect).toBe('help');
      expect(component.currentField).toBe('fuelCost');
    });

    it('setBaselineSelected and setModificationSelected toggle baselineSelected', () => {
      component.setModificationSelected();
      expect(component.baselineSelected).toBeFalse();
      component.setBaselineSelected();
      expect(component.baselineSelected).toBeTrue();
    });

    it('setSmallScreenTab selects baseline or modification by tab and leaves selection alone for details', () => {
      component.setSmallScreenTab('modification');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('baseline');
      expect(component.baselineSelected).toBeTrue();
    });

    it('save emits the treasure hunt object', () => {
      const emitSpy = spyOn(component.emitSave, 'emit');
      component.createModification();
      component.save();
      expect(emitSpy).toHaveBeenCalledWith({
        baseline: component.baselineData,
        modification: component.modificationData,
        opportunityType: Treasure.naturalGasReduction,
      });
    });

    it('cancel emits true', () => {
      const emitSpy = spyOn(component.emitCancel, 'emit');
      component.cancel();
      expect(emitSpy).toHaveBeenCalledWith(true);
    });
  });

  describe('calculation triggers', () => {
    beforeEach(() => {
      createComponent();
    });

    it('updateBaselineData copies the emitted equipment into the baseline and recalculates', () => {
      serviceSpy.getResults.and.returnValue(makeResults(500));
      component.updateBaselineData(makeEquipmentData(0, { name: 'Renamed', measurementMethod: 2, units: 3 }), 0);
      expect(component.baselineData[0].name).toBe('Renamed');
      expect(component.baselineData[0].measurementMethod).toBe(2);
      expect(component.baselineData[0].units).toBe(3);
      expect(component.naturalGasReductionResults.annualEnergySavings).toBe(500);
    });

    it('updateModificationData copies the emitted equipment into the modification and recalculates', () => {
      component.createModification();
      serviceSpy.getResults.and.returnValue(makeResults(750));
      component.updateModificationData(makeEquipmentData(0, { fuelCost: 9 }), 0);
      expect(component.modificationData[0].fuelCost).toBe(9);
      expect(serviceSpy.getResults).toHaveBeenCalledWith(MOCK_SETTINGS, component.baselineData, component.modificationData);
      expect(component.naturalGasReductionResults.annualEnergySavings).toBe(750);
    });
  });

  describe('template visibility', () => {
    describe('treasure hunt actions', () => {
      it('hides the save/cancel actions outside treasure hunt', () => {
        createComponent();
        expect(query('.treasure-hunt-help')).toBeNull();
        expect(query('.action-item')).toBeNull();
      });

      it('shows the save/cancel actions in treasure hunt', () => {
        createComponent({ inTreasureHunt: true });
        expect(query('.treasure-hunt-help')).not.toBeNull();
        expect(fixture.nativeElement.querySelectorAll('.action-item').length).toBe(2);
      });
    });

    describe('baseline equipment', () => {
      beforeEach(() => {
        createComponent();
      });

      it('renders one baseline form per baseline equipment', () => {
        expect(getBaselineForms().length).toBe(1);
        component.addBaselineEquipment();
        fixture.detectChanges();
        expect(getBaselineForms().length).toBe(2);
      });

      it('renders no baseline forms when all baseline equipment is removed', () => {
        component.removeBaselineEquipment(0);
        fixture.detectChanges();
        expect(getBaselineForms().length).toBe(0);
      });

      it('keeps the remaining form DOM node when the first baseline equipment is removed (identity tracking)', () => {
        component.addBaselineEquipment();
        fixture.detectChanges();
        const secondForm = getBaselineForms()[1];
        component.removeBaselineEquipment(0);
        fixture.detectChanges();
        expect(getBaselineForms().length).toBe(1);
        expect(getBaselineForms()[0]).toBe(secondForm);
      });
    });

    describe('modification panel', () => {
      beforeEach(() => {
        createComponent();
      });

      it('shows the add-modification prompt and hides modification forms when no modification exists', () => {
        expect(getAddModificationButton()).not.toBeNull();
        expect(getPanels()[1].querySelector('.add-fixture')).toBeNull();
        expect(getModificationForms().length).toBe(0);
      });

      it('shows the modification forms and hides the prompt when a modification exists', () => {
        component.createModification();
        fixture.detectChanges();
        expect(getAddModificationButton()).toBeNull();
        expect(getPanels()[1].querySelector('.add-fixture')).not.toBeNull();
        expect(getModificationForms().length).toBe(1);
      });

      it('renders one modification form per modification equipment', () => {
        component.createModification();
        component.addModificationEquipment();
        fixture.detectChanges();
        expect(getModificationForms().length).toBe(2);
      });

      it('keeps the remaining modification form DOM node when the first modification is removed (identity tracking)', () => {
        component.createModification();
        component.addModificationEquipment();
        fixture.detectChanges();
        const secondForm = getModificationForms()[1];
        component.removeModificationEquipment(0);
        fixture.detectChanges();
        expect(getModificationForms().length).toBe(1);
        expect(getModificationForms()[0]).toBe(secondForm);
      });

      it('returns to the add-modification prompt when the last modification is removed', () => {
        component.createModification();
        fixture.detectChanges();
        component.removeModificationEquipment(0);
        fixture.detectChanges();
        expect(getAddModificationButton()).not.toBeNull();
        expect(getModificationForms().length).toBe(0);
      });
    });

    describe('results/help tabs', () => {
      beforeEach(() => {
        createComponent();
      });

      it('shows results and hides help on the results tab', () => {
        expect(query('app-natural-gas-reduction-results')).not.toBeNull();
        expect(query('app-natural-gas-reduction-help')).toBeNull();
      });

      it('shows help and hides results on the help tab', () => {
        component.setTab('help');
        fixture.detectChanges();
        expect(query('app-natural-gas-reduction-help')).not.toBeNull();
        expect(query('app-natural-gas-reduction-results')).toBeNull();
      });

      it('shows neither panel for an unrecognized tab', () => {
        component.setTab('other');
        fixture.detectChanges();
        expect(query('app-natural-gas-reduction-help')).toBeNull();
        expect(query('app-natural-gas-reduction-results')).toBeNull();
      });
    });
  });

  describe('destroy', () => {
    // The component names its hook `ngOnDestory`, so Angular never calls it on destroy.
    it('does not write calculator data to the service when the fixture is destroyed', () => {
      createComponent();
      component.createModification();
      fixture.destroy();
      expect(serviceSpy.baselineData).toBeUndefined();
      expect(serviceSpy.modificationData).toBeUndefined();
    });

    it('ngOnDestory persists the calculator data to the service when not in treasure hunt', () => {
      createComponent();
      component.createModification();
      component.ngOnDestory();
      expect(serviceSpy.baselineData).toBe(component.baselineData);
      expect(serviceSpy.modificationData).toBe(component.modificationData);
    });

    it('ngOnDestory clears the calculator data on the service when in treasure hunt', () => {
      serviceSpy.baselineData = [makeEquipmentData(0)];
      serviceSpy.modificationData = [makeEquipmentData(0)];
      createComponent({ inTreasureHunt: true });
      component.ngOnDestory();
      expect(serviceSpy.baselineData).toBeUndefined();
      expect(serviceSpy.modificationData).toBeUndefined();
    });
  });
});
