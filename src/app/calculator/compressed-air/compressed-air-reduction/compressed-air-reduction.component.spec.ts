import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { CompressedAirReductionComponent } from './compressed-air-reduction.component';
import { CompressedAirReductionService } from './compressed-air-reduction.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Settings } from '../../../shared/models/settings';
import { OperatingHours } from '../../../shared/models/operations';
import { CompressedAirReductionData } from '../../../shared/models/standalone';
import { CompressedAirReductionTreasureHunt, Treasure } from '../../../shared/models/treasure-hunt';

const GLOBAL_SETTINGS = { unitsOfMeasure: 'Imperial', defaultPanelTab: 'help' } as Settings;
const MOCK_OPERATING_HOURS = { hoursPerYear: 5000 } as OperatingHours;

function makeData(index: number, overrides: Partial<CompressedAirReductionData> = {}): CompressedAirReductionData {
  return {
    name: 'Equipment #' + (index + 1),
    hoursPerYear: 8760,
    utilityType: 1,
    utilityCost: 0.066,
    compressedAirCost: 0.12,
    electricityCost: 0.066,
    measurementMethod: 0,
    flowMeterMethodData: { meterReading: 0.2 },
    bagMethodData: { bagVolume: 3.92, operatingTime: 0, bagFillTime: 80 },
    pressureMethodData: { nozzleType: 0, numberOfNozzles: 3, supplyPressure: 80 },
    otherMethodData: { consumption: 1750 },
    compressorElectricityData: { compressorControl: 8, compressorControlAdjustment: 25, compressorSpecificPowerControl: 0, compressorSpecificPower: 16 },
    units: 1,
    ...overrides,
  };
}

describe('CompressedAirReductionComponent', () => {
  let component: CompressedAirReductionComponent;
  let fixture: ComponentFixture<CompressedAirReductionComponent>;
  let serviceSpy: jasmine.SpyObj<CompressedAirReductionService>;
  let settingsDbServiceSpy: jasmine.SpyObj<SettingsDbService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getPanels(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.calculator-panel-container'));
  }

  function getBaselineForms(): Array<HTMLElement> {
    return Array.from(getPanels()[0].querySelectorAll('app-compressed-air-reduction-form'));
  }

  function getModificationForms(): Array<HTMLElement> {
    return Array.from(getPanels()[1].querySelectorAll('app-compressed-air-reduction-form'));
  }

  function getAddModificationButton(): HTMLElement | null {
    return Array.from(getPanels()[1].querySelectorAll('button'))
      .find((button: HTMLElement) => button.textContent.includes('Add Modified Condition')) as HTMLElement ?? null;
  }

  function createComponent(inputs: { inTreasureHunt?: boolean, settings?: Settings } = {}): void {
    fixture = TestBed.createComponent(CompressedAirReductionComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('operatingHours', MOCK_OPERATING_HOURS);
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    if (inputs.settings !== undefined) {
      fixture.componentRef.setInput('settings', inputs.settings);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj('CompressedAirReductionService', ['initObject', 'calculateResults', 'generateExample']);
    serviceSpy.baselineData = undefined;
    serviceSpy.modificationData = undefined;
    serviceSpy.initObject.and.callFake((index: number) => makeData(index));
    serviceSpy.generateExample.and.callFake((settings: Settings, isBaseline: boolean) => makeData(0, { name: isBaseline ? 'Baseline Example' : 'Modification Example' }));

    settingsDbServiceSpy = jasmine.createSpyObj('SettingsDbService', [], { globalSettings: GLOBAL_SETTINGS });
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);

    await TestBed.configureTestingModule({
      declarations: [CompressedAirReductionComponent],
      providers: [
        { provide: CompressedAirReductionService, useValue: serviceSpy },
        { provide: SettingsDbService, useValue: settingsDbServiceSpy },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event', () => {
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-CA-reduction');
    });

    it('selects the default panel tab from the global settings', () => {
      createComponent();
      expect(component.tabSelect).toBe('help');
    });

    it('falls back to the global settings when none are passed in', () => {
      createComponent();
      expect(component.settings).toBe(GLOBAL_SETTINGS);
    });

    it('keeps settings that are passed in', () => {
      const settings = { unitsOfMeasure: 'Metric' } as Settings;
      createComponent({ settings: settings });
      expect(component.settings).toBe(settings);
    });

    it('creates one electricity baseline equipment when the service has no saved data', () => {
      createComponent();
      expect(serviceSpy.initObject).toHaveBeenCalledWith(0, GLOBAL_SETTINGS, MOCK_OPERATING_HOURS, 1);
      expect(component.baselineData).toEqual([makeData(0)]);
      expect(component.modificationData).toBeUndefined();
      expect(component.modificationExists).toBeFalse();
    });

    it('restores saved baseline and modification data from the service', () => {
      const baseline = [makeData(0), makeData(1)];
      const modification = [makeData(0, { name: 'Saved Mod' }), makeData(1)];
      serviceSpy.baselineData = baseline;
      serviceSpy.modificationData = modification;
      createComponent();
      expect(serviceSpy.initObject).not.toHaveBeenCalled();
      expect(component.baselineData).toBe(baseline);
      expect(component.modificationData.map(data => data.name)).toEqual(['Saved Mod', 'Equipment #2']);
      expect(component.modificationExists).toBeTrue();
    });

    it('pads a shorter saved modification with copies of the baseline equipment', () => {
      serviceSpy.baselineData = [makeData(0), makeData(1)];
      serviceSpy.modificationData = [makeData(0, { name: 'Saved Mod' })];
      createComponent();
      expect(component.modificationData.length).toBe(2);
      expect(component.modificationData[1]).toEqual(component.baselineData[1]);
      expect(component.modificationData[1]).not.toBe(component.baselineData[1]);
    });

    it('trims a longer saved modification to the baseline length', () => {
      serviceSpy.baselineData = [makeData(0)];
      serviceSpy.modificationData = [makeData(0), makeData(1)];
      createComponent();
      expect(component.modificationData.length).toBe(1);
    });

    it('does not flag a modification when the saved modification list is empty', () => {
      serviceSpy.modificationData = [];
      createComponent();
      expect(component.modificationExists).toBeFalse();
    });

    it('calculates results for the initial data', () => {
      createComponent();
      expect(serviceSpy.calculateResults).toHaveBeenCalledWith(GLOBAL_SETTINGS, component.baselineData, undefined);
    });
  });

  describe('user actions', () => {
    beforeEach(() => {
      createComponent();
    });

    it('addEquipment appends baseline equipment with the first equipment utility type and recalculates', () => {
      component.baselineData[0].utilityType = 0;
      serviceSpy.calculateResults.calls.reset();
      component.addEquipment();
      expect(serviceSpy.initObject).toHaveBeenCalledWith(1, GLOBAL_SETTINGS, MOCK_OPERATING_HOURS, 0);
      expect(component.baselineData.length).toBe(2);
      expect(serviceSpy.calculateResults).toHaveBeenCalledTimes(1);
    });

    it('addEquipment also appends a copy to the modification when one exists', () => {
      component.createModification();
      component.addEquipment();
      expect(component.modificationData.length).toBe(2);
      expect(component.modificationData[1]).toEqual(component.baselineData[1]);
      expect(component.modificationData[1]).not.toBe(component.baselineData[1]);
    });

    it('removeBaselineEquipment removes the equipment from baseline and modification and recalculates', () => {
      component.addEquipment();
      component.createModification();
      serviceSpy.calculateResults.calls.reset();
      component.removeBaselineEquipment(0);
      expect(component.baselineData.map(data => data.name)).toEqual(['Equipment #2']);
      expect(component.modificationData.map(data => data.name)).toEqual(['Equipment #2']);
      expect(serviceSpy.calculateResults).toHaveBeenCalledTimes(1);
    });

    it('removeModificationEquipment removes the equipment from modification and baseline', () => {
      component.addEquipment();
      component.createModification();
      component.removeModificationEquipment(0);
      expect(component.modificationData.map(data => data.name)).toEqual(['Equipment #2']);
      expect(component.baselineData.map(data => data.name)).toEqual(['Equipment #2']);
      expect(component.modificationExists).toBeTrue();
    });

    it('removeModificationEquipment ignores removing the last modification equipment', () => {
      component.createModification();
      serviceSpy.calculateResults.calls.reset();
      component.removeModificationEquipment(0);
      expect(component.modificationData.length).toBe(1);
      expect(component.modificationExists).toBeTrue();
      expect(serviceSpy.calculateResults).not.toHaveBeenCalled();
    });

    it('createModification copies the baseline, calculates with it, and selects the modification panel', () => {
      component.createModification();
      expect(component.modificationData).toEqual(component.baselineData);
      expect(component.modificationData[0]).not.toBe(component.baselineData[0]);
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeFalse();
    });

    it('updateBaselineData copies the emitted fields into the baseline entry and recalculates', () => {
      const original = component.baselineData[0];
      const updated = makeData(0, { name: 'Blow Off', hoursPerYear: 100, utilityType: 0, measurementMethod: 3 });
      serviceSpy.calculateResults.calls.reset();
      component.updateBaselineData(updated, 0);
      expect(component.baselineData[0]).toBe(original);
      expect(component.baselineData[0]).toEqual({ ...updated, utilityCost: updated.compressedAirCost });
      expect(serviceSpy.calculateResults).toHaveBeenCalledTimes(1);
    });

    it('updateDataArray uses the electricity cost as the utility cost for electricity', () => {
      component.updateBaselineData(makeData(0, { utilityType: 1, electricityCost: 0.2, compressedAirCost: 0.5 }), 0);
      expect(component.baselineData[0].utilityCost).toBe(0.2);
    });

    it('updateModificationData copies the emitted fields into the modification entry and calculates with it', () => {
      component.createModification();
      const updated = makeData(0, { name: 'Mod Blow Off', otherMethodData: { consumption: 5 } });
      component.updateModificationData(updated, 0);
      expect(component.modificationData[0]).toEqual(updated);
      expect(component.baselineData[0].name).toBe('Equipment #1');
      expect(serviceSpy.calculateResults).toHaveBeenCalledWith(GLOBAL_SETTINGS, component.baselineData, component.modificationData);
    });

    it('btnResetData restores one baseline equipment and removes the modification', () => {
      component.createModification();
      component.addEquipment();
      component.btnResetData();
      expect(component.baselineData).toEqual([makeData(0)]);
      expect(component.modificationData).toEqual([]);
      expect(component.modificationExists).toBeFalse();
      expect(serviceSpy.calculateResults).toHaveBeenCalledWith(GLOBAL_SETTINGS, component.baselineData, undefined);
    });

    it('btnGenerateExample builds baseline and modification examples, stores them, and recalculates', () => {
      component.setModificationSelected();
      component.btnGenerateExample();
      expect(serviceSpy.generateExample).toHaveBeenCalledWith(GLOBAL_SETTINGS, true);
      expect(serviceSpy.generateExample).toHaveBeenCalledWith(GLOBAL_SETTINGS, false);
      expect(component.baselineData.map(data => data.name)).toEqual(['Baseline Example']);
      expect(component.modificationData.map(data => data.name)).toEqual(['Modification Example']);
      expect(serviceSpy.baselineData).toBe(component.baselineData);
      expect(serviceSpy.modificationData).toBe(component.modificationData);
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeTrue();
      expect(serviceSpy.calculateResults).toHaveBeenCalledWith(GLOBAL_SETTINGS, component.baselineData, component.modificationData);
    });

    it('save emits the baseline and modification as a compressed air treasure', () => {
      const emitted: Array<CompressedAirReductionTreasureHunt> = [];
      component.emitSave.subscribe(value => emitted.push(value));
      component.createModification();
      component.save();
      expect(emitted).toEqual([{ baseline: component.baselineData, modification: component.modificationData, opportunityType: Treasure.compressedAir }]);
    });

    it('cancel emits true', () => {
      const emitted: Array<boolean> = [];
      component.emitCancel.subscribe(value => emitted.push(value));
      component.cancel();
      expect(emitted).toEqual([true]);
    });

    it('setTab and changeField update the panel state', () => {
      component.setTab('results');
      component.changeField('utilityType');
      expect(component.tabSelect).toBe('results');
      expect(component.currentField).toBe('utilityType');
    });

    it('setBaselineSelected and setModificationSelected toggle the selected panel', () => {
      component.setModificationSelected();
      expect(component.baselineSelected).toBeFalse();
      component.setBaselineSelected();
      expect(component.baselineSelected).toBeTrue();
    });

    it('setSmallScreenTab selects the matching panel', () => {
      component.setSmallScreenTab('modification');
      expect(component.smallScreenTab).toBe('modification');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('details');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('baseline');
      expect(component.baselineSelected).toBeTrue();
    });
  });

  describe('template visibility', () => {
    it('hides the treasure hunt actions outside a treasure hunt', () => {
      createComponent({ inTreasureHunt: false });
      expect(query('.fa-save')).toBeNull();
      expect(query('.treasure-hunt-help')).toBeNull();
    });

    it('shows the treasure hunt actions in a treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-times')).not.toBeNull();
      expect(query('.treasure-hunt-help')).not.toBeNull();
    });

    it('renders one baseline form per baseline equipment', () => {
      createComponent();
      expect(getBaselineForms().length).toBe(1);
      component.addEquipment();
      fixture.detectChanges();
      expect(getBaselineForms().length).toBe(2);
    });

    it('removes the deleted baseline form rather than the last one', () => {
      createComponent();
      component.addEquipment();
      fixture.detectChanges();
      const secondForm = getBaselineForms()[1];

      component.removeBaselineEquipment(0);
      fixture.detectChanges();

      // Items are tracked by identity, so the remaining equipment keeps its existing form instance.
      expect(getBaselineForms().length).toBe(1);
      expect(getBaselineForms()[0]).toBe(secondForm);
    });

    it('shows the add-modification prompt and no modification forms without a modification', () => {
      createComponent();
      expect(getAddModificationButton()).not.toBeNull();
      expect(getModificationForms().length).toBe(0);
    });

    it('shows the modification forms and hides the prompt once a modification exists', () => {
      createComponent();
      component.addEquipment();
      component.createModification();
      fixture.detectChanges();
      expect(getAddModificationButton()).toBeNull();
      expect(getModificationForms().length).toBe(2);
      expect(getPanels()[1].querySelector('.add-fixture')).not.toBeNull();
    });

    it('removes the deleted modification form rather than the last one', () => {
      createComponent();
      component.addEquipment();
      component.createModification();
      fixture.detectChanges();
      const secondForm = getModificationForms()[1];

      component.removeModificationEquipment(0);
      fixture.detectChanges();

      expect(getModificationForms().length).toBe(1);
      expect(getModificationForms()[0]).toBe(secondForm);
    });

    it('shows the prompt again after the data is reset', () => {
      createComponent();
      component.createModification();
      fixture.detectChanges();
      component.btnResetData();
      fixture.detectChanges();
      expect(getAddModificationButton()).not.toBeNull();
      expect(getModificationForms().length).toBe(0);
    });

    it('shows the results and hides the help on the results tab', () => {
      createComponent();
      component.setTab('results');
      fixture.detectChanges();
      expect(query('app-compressed-air-reduction-results')).not.toBeNull();
      expect(query('app-compressed-air-reduction-help')).toBeNull();
    });

    it('shows the help and hides the results on the help tab', () => {
      createComponent();
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-compressed-air-reduction-help')).not.toBeNull();
      expect(query('app-compressed-air-reduction-results')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('saves the baseline and modification to the service outside a treasure hunt', () => {
      createComponent({ inTreasureHunt: false });
      component.createModification();
      const baseline = component.baselineData;
      const modification = component.modificationData;
      fixture.destroy();
      expect(serviceSpy.baselineData).toBe(baseline);
      expect(serviceSpy.modificationData).toBe(modification);
    });

    it('clears the saved data in the service inside a treasure hunt', () => {
      serviceSpy.baselineData = [makeData(0)];
      serviceSpy.modificationData = [makeData(0)];
      createComponent({ inTreasureHunt: true });
      fixture.destroy();
      expect(serviceSpy.baselineData).toBeUndefined();
      expect(serviceSpy.modificationData).toBeUndefined();
    });
  });
});
