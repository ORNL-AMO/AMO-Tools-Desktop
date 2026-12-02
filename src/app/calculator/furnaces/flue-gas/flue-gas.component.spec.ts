import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { FlueGasComponent } from './flue-gas.component';
import { FlueGasService } from './flue-gas.service';
import { FlueGasEnergyData } from './energy-form.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { FlueGas, FlueGasOutput, FlueGasResult } from '../../../shared/models/phast/losses/flueGas';
import { Settings } from '../../../shared/models/settings';
import { OperatingHours } from '../../../shared/models/operations';
import { Treasure } from '../../../shared/models/treasure-hunt';

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

@Pipe({ name: 'sigFigs', standalone: false })
class SigFigsStubPipe implements PipeTransform {
  transform(value: number): string {
    return String(value);
  }
}

function makeResult(overrides: Partial<FlueGasResult> = {}): FlueGasResult {
  return {
    calculatedFlueGasO2: 2.5,
    calculatedExcessAir: 12.25,
    availableHeat: 81.4,
    flueGasLosses: 1.25,
    heatInput: 10.5,
    availableHeatError: undefined,
    ...overrides,
  } as FlueGasResult;
}

function makeOutput(baseline: Partial<FlueGasResult> = {}, modification: Partial<FlueGasResult> = {}): FlueGasOutput {
  return { baseline: makeResult(baseline), modification: makeResult(modification), fuelSavings: 0, costSavings: 0 } as FlueGasOutput;
}

const EMPTY_RESULT: Partial<FlueGasResult> = { calculatedFlueGasO2: 0, calculatedExcessAir: 0, availableHeat: 0, flueGasLosses: 0, heatInput: 0 };

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const DASHES = '— —';

const GLOBAL_SETTINGS = {
  unitsOfMeasure: 'Imperial',
  defaultPanelTab: 'results',
  phastRollupFuelUnit: 'MMBtu',
  energyResultUnit: 'MMBtu',
} as Settings;

interface FlueGasInputs {
  inTreasureHunt?: boolean;
  operatingHours?: OperatingHours;
}

describe('FlueGasComponent', () => {
  let component: FlueGasComponent;
  let fixture: ComponentFixture<FlueGasComponent>;
  let flueGasServiceSpy: jasmine.SpyObj<FlueGasService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let baselineData: BehaviorSubject<FlueGas>;
  let modificationData: BehaviorSubject<FlueGas>;
  let baselineEnergyData: BehaviorSubject<FlueGasEnergyData>;
  let modificationEnergyData: BehaviorSubject<FlueGasEnergyData>;
  let output: BehaviorSubject<FlueGasOutput>;
  let modalOpen: BehaviorSubject<boolean>;
  let resetData: BehaviorSubject<boolean>;
  let currentField: BehaviorSubject<string>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getPanels(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.calculator-panel-container'));
  }

  function getBaselinePanel(): HTMLElement {
    return getPanels()[0];
  }

  function getModificationPanel(): HTMLElement {
    return getPanels()[1];
  }

  function getResultLabels(panel: HTMLElement): Array<string> {
    return Array.from(panel.querySelectorAll('.form-group.m-0 > label')).map((label: HTMLElement) => collapseWhitespace(label.textContent));
  }

  // value text under a result label in the given panel
  function getResultValues(panel: HTMLElement, label: string): Array<string> {
    const groups: Array<HTMLElement> = Array.from(panel.querySelectorAll('.form-group.m-0'));
    const group = groups.find((g: HTMLElement) => collapseWhitespace(g.querySelector('label').textContent) === label);
    return Array.from(group.querySelectorAll(':scope > div')).map((div: HTMLElement) => collapseWhitespace(div.textContent));
  }

  function getWarnings(panel: HTMLElement): Array<string> {
    return Array.from(panel.querySelectorAll('.alert-warning')).map((warning: HTMLElement) => collapseWhitespace(warning.textContent));
  }

  function createComponent(inputs: FlueGasInputs = {}): void {
    fixture = TestBed.createComponent(FlueGasComponent);
    component = fixture.componentInstance;
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    if (inputs.operatingHours !== undefined) {
      fixture.componentRef.setInput('operatingHours', inputs.operatingHours);
    }
    fixture.detectChanges();
  }

  function emitOutput(value: FlueGasOutput): void {
    output.next(value);
    fixture.detectChanges();
  }

  function createWithModification(value: FlueGasOutput = makeOutput()): void {
    output.next(value);
    modificationData.next({ flueGasType: 'By Volume' } as FlueGas);
    createComponent();
  }

  beforeEach(async () => {
    baselineData = new BehaviorSubject<FlueGas>(undefined);
    modificationData = new BehaviorSubject<FlueGas>(undefined);
    baselineEnergyData = new BehaviorSubject<FlueGasEnergyData>(undefined);
    modificationEnergyData = new BehaviorSubject<FlueGasEnergyData>(undefined);
    output = new BehaviorSubject<FlueGasOutput>(undefined);
    modalOpen = new BehaviorSubject<boolean>(false);
    resetData = new BehaviorSubject<boolean>(undefined);
    currentField = new BehaviorSubject<string>('default');
    flueGasServiceSpy = jasmine.createSpyObj('FlueGasService',
      ['calculate', 'initDefaultEmptyOutput', 'initDefaultEmptyInputs', 'initModification', 'generateExampleData'],
      { baselineData, modificationData, baselineEnergyData, modificationEnergyData, output, modalOpen, resetData, currentField });
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [FlueGasComponent, SettingsLabelStubPipe, SigFigsStubPipe],
      providers: [
        { provide: FlueGasService, useValue: flueGasServiceSpy },
        { provide: SettingsDbService, useValue: { globalSettings: GLOBAL_SETTINGS } as Partial<SettingsDbService> },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('sends the analytics event and uses the global settings', () => {
      createComponent();
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-PH-flue-gas');
      expect(component.settings).toBe(GLOBAL_SETTINGS);
      expect(component.tabSelect).toBe('results');
    });

    it('initializes empty inputs and output when there is no baseline data', () => {
      createComponent();
      expect(flueGasServiceSpy.initDefaultEmptyOutput).toHaveBeenCalled();
      expect(flueGasServiceSpy.initDefaultEmptyInputs).toHaveBeenCalledWith(undefined);
      expect(component.modificationExists).toBeFalse();
    });

    it('initializes inputs with the treasure hunt operating hours', () => {
      createComponent({ inTreasureHunt: true, operatingHours: { hoursPerYear: 6000 } as OperatingHours });
      expect(flueGasServiceSpy.initDefaultEmptyInputs).toHaveBeenCalledWith(6000);
    });

    it('keeps existing inputs and their fuel type', () => {
      baselineData.next({ flueGasType: 'By Mass' } as FlueGas);
      createComponent();
      expect(flueGasServiceSpy.initDefaultEmptyInputs).not.toHaveBeenCalled();
      expect(component.method).toBe('By Mass');
      expect(flueGasServiceSpy.calculate).toHaveBeenCalledWith(GLOBAL_SETTINGS, false, true);
    });

    it('marks the modification as existing when modification data exists', () => {
      createWithModification();
      expect(component.modificationExists).toBeTrue();
    });
  });

  describe('treasure hunt actions', () => {
    it('hides the save and cancel actions outside treasure hunt', () => {
      createComponent();
      expect(query('.fa-save')).toBeNull();
      expect(query('.fa-times')).toBeNull();
    });

    it('shows the save and cancel actions in treasure hunt', () => {
      createComponent({ inTreasureHunt: true, operatingHours: { hoursPerYear: 8760 } as OperatingHours });
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-times')).not.toBeNull();
    });

    it('emits the saved treasure', () => {
      createComponent();
      const emitSpy = spyOn(component.emitSave, 'emit');
      baselineEnergyData.next({ hoursPerYear: 8760 });
      component.save();
      expect(emitSpy).toHaveBeenCalledWith(jasmine.objectContaining({
        baselineEnergyData: { hoursPerYear: 8760 },
        opportunityType: Treasure.flueGas,
      }));
    });

    it('emits cancel', () => {
      createComponent();
      const emitSpy = spyOn(component.emitCancel, 'emit');
      component.cancel();
      expect(emitSpy).toHaveBeenCalledWith(true);
    });
  });

  describe('fuel type forms', () => {
    it('shows only the volume form in the baseline for gas', () => {
      createComponent();
      expect(getBaselinePanel().querySelector('app-flue-gas-form-volume')).not.toBeNull();
      expect(getBaselinePanel().querySelector('app-flue-gas-form-mass')).toBeNull();
    });

    it('shows only the mass form in the baseline for solid/liquid', () => {
      baselineData.next({ flueGasType: 'By Mass' } as FlueGas);
      createComponent();
      expect(getBaselinePanel().querySelector('app-flue-gas-form-mass')).not.toBeNull();
      expect(getBaselinePanel().querySelector('app-flue-gas-form-volume')).toBeNull();
    });

    it('shows the matching form in the modification panel', () => {
      createWithModification();
      expect(getModificationPanel().querySelector('app-flue-gas-form-volume')).not.toBeNull();
      expect(getModificationPanel().querySelector('app-flue-gas-form-mass')).toBeNull();
      component.method = 'By Mass';
      fixture.detectChanges();
      expect(getModificationPanel().querySelector('app-flue-gas-form-mass')).not.toBeNull();
      expect(getModificationPanel().querySelector('app-flue-gas-form-volume')).toBeNull();
    });
  });

  describe('baseline results', () => {
    it('hides the results block when there is no output', () => {
      createComponent();
      expect(getResultLabels(getBaselinePanel())).toEqual([]);
    });

    it('shows each baseline result value', () => {
      output.next(makeOutput());
      createComponent();
      const panel = getBaselinePanel();
      expect(getResultLabels(panel)).toEqual(['O2 In Flue Gas', 'Excess Air', 'Available Heat', 'Flue Gas Losses']);
      expect(getResultValues(panel, 'O2 In Flue Gas')).toEqual(['2.5 %']);
      expect(getResultValues(panel, 'Excess Air')).toEqual(['12.25 %']);
      expect(getResultValues(panel, 'Available Heat')).toEqual(['81.4 %']);
      expect(getResultValues(panel, 'Flue Gas Losses')).toEqual(['1.25 MMBtu/hr']);
    });

    it('shows dashes for zero baseline results', () => {
      output.next(makeOutput(EMPTY_RESULT));
      createComponent();
      const panel = getBaselinePanel();
      ['O2 In Flue Gas', 'Excess Air', 'Available Heat', 'Flue Gas Losses'].forEach((label: string) => {
        expect(getResultValues(panel, label)).toEqual([DASHES]);
      });
    });

    it('shows the baseline available heat warning only when there is an error', () => {
      output.next(makeOutput());
      createComponent();
      expect(getWarnings(getBaselinePanel())).toEqual([]);
      emitOutput(makeOutput({ availableHeatError: 'Baseline heat error' }));
      expect(getWarnings(getBaselinePanel())).toEqual(['Baseline heat error']);
    });
  });

  describe('modification panel', () => {
    it('shows the add modification prompt when no modification exists', () => {
      output.next(makeOutput());
      createComponent();
      const panel = getModificationPanel();
      expect(panel.querySelector('.no-data')).not.toBeNull();
      expect(panel.querySelector('app-energy-form')).toBeNull();
      expect(getResultLabels(panel)).toEqual([]);
    });

    it('shows the modification form and results when a modification exists', () => {
      createWithModification();
      const panel = getModificationPanel();
      expect(panel.querySelector('.no-data')).toBeNull();
      expect(panel.querySelector('app-energy-form')).not.toBeNull();
      expect(getResultLabels(panel)).toEqual(['Fuel Consumption', 'O2 In Flue Gas', 'Excess Air', 'Available Heat', 'Flue Gas Losses']);
      expect(getResultValues(panel, 'Fuel Consumption')).toEqual(['10.5 MMBtu/hr']);
      expect(getResultValues(panel, 'O2 In Flue Gas')).toEqual(['2.5 %']);
      expect(getResultValues(panel, 'Excess Air')).toEqual(['12.25 %']);
      expect(getResultValues(panel, 'Available Heat')).toEqual(['81.4 %']);
      expect(getResultValues(panel, 'Flue Gas Losses')).toEqual(['1.25 MMBtu/hr']);
    });

    it('shows dashes for zero modification results', () => {
      createWithModification(makeOutput({}, EMPTY_RESULT));
      const panel = getModificationPanel();
      ['Fuel Consumption', 'O2 In Flue Gas', 'Excess Air', 'Available Heat', 'Flue Gas Losses'].forEach((label: string) => {
        expect(getResultValues(panel, label)).toEqual([DASHES]);
      });
    });

    it('shows the modification available heat warning only when there is an error', () => {
      createWithModification();
      expect(getWarnings(getModificationPanel())).toEqual([]);
      emitOutput(makeOutput({}, { availableHeatError: 'Modification heat error' }));
      expect(getWarnings(getModificationPanel())).toEqual(['Modification heat error']);
    });

    it('creates a modification and selects it', () => {
      output.next(makeOutput());
      createComponent();
      component.createModification();
      fixture.detectChanges();
      expect(flueGasServiceSpy.initModification).toHaveBeenCalled();
      expect(component.baselineSelected).toBeFalse();
      expect(getModificationPanel().querySelector('.no-data')).toBeNull();
      expect(getModificationPanel().querySelector('app-energy-form')).not.toBeNull();
    });
  });

  describe('help and results tabs', () => {
    beforeEach(() => createComponent());

    it('shows results and hides help on the results tab', () => {
      expect(query('app-flue-gas-results')).not.toBeNull();
      expect(query('app-flue-gas-help')).toBeNull();
    });

    it('shows help and hides results on the help tab', () => {
      component.setTab('help');
      fixture.detectChanges();
      expect(query('app-flue-gas-help')).not.toBeNull();
      expect(query('app-flue-gas-results')).toBeNull();
    });
  });

  describe('user actions', () => {
    it('resets data and removes the modification', () => {
      createWithModification();
      component.method = 'By Mass';
      component.btnResetData();
      fixture.detectChanges();
      expect(flueGasServiceSpy.initDefaultEmptyInputs).toHaveBeenCalled();
      expect(resetData.getValue()).toBeTrue();
      expect(modificationData.getValue()).toBeUndefined();
      expect(component.method).toBe('By Volume');
      expect(getModificationPanel().querySelector('.no-data')).not.toBeNull();
    });

    it('generates example data with a modification', () => {
      output.next(makeOutput());
      createComponent();
      component.btnGenerateExample();
      fixture.detectChanges();
      expect(flueGasServiceSpy.generateExampleData).toHaveBeenCalledWith(GLOBAL_SETTINGS);
      expect(component.modificationExists).toBeTrue();
      expect(component.baselineSelected).toBeTrue();
      expect(getModificationPanel().querySelector('.no-data')).toBeNull();
    });

    it('resets output when the fuel type changes', () => {
      createComponent();
      flueGasServiceSpy.initDefaultEmptyOutput.calls.reset();
      component.changeFuelType();
      expect(flueGasServiceSpy.initDefaultEmptyOutput).toHaveBeenCalled();
    });

    it('publishes the focused field', () => {
      createComponent();
      component.focusField('measurementType');
      expect(currentField.getValue()).toBe('measurementType');
    });

    it('selects baseline or modification from the small screen tabs', () => {
      createComponent();
      component.setSmallScreenTab('modification');
      expect(component.baselineSelected).toBeFalse();
      component.setSmallScreenTab('baseline');
      expect(component.baselineSelected).toBeTrue();
    });
  });

  describe('observers', () => {
    it('tracks the modal open state', () => {
      createComponent();
      modalOpen.next(true);
      expect(component.isModalOpen).toBeTrue();
    });

    it('recalculates when energy data changes', () => {
      createComponent();
      flueGasServiceSpy.calculate.calls.reset();
      baselineEnergyData.next({ hoursPerYear: 8760 });
      modificationEnergyData.next({ hoursPerYear: 8760 });
      expect(flueGasServiceSpy.calculate).toHaveBeenCalledTimes(2);
    });
  });

  describe('destroy', () => {
    it('stops recalculating after destroy', () => {
      createComponent();
      fixture.destroy();
      flueGasServiceSpy.calculate.calls.reset();
      baselineData.next({ flueGasType: 'By Volume' } as FlueGas);
      baselineEnergyData.next({ hoursPerYear: 8760 });
      expect(flueGasServiceSpy.calculate).not.toHaveBeenCalled();
    });

    it('clears service data on destroy in treasure hunt', () => {
      createComponent({ inTreasureHunt: true, operatingHours: { hoursPerYear: 8760 } as OperatingHours });
      baselineData.next({ flueGasType: 'By Volume' } as FlueGas);
      baselineEnergyData.next({ hoursPerYear: 8760 });
      fixture.destroy();
      expect(baselineData.getValue()).toBeUndefined();
      expect(modificationData.getValue()).toBeUndefined();
      expect(baselineEnergyData.getValue()).toBeUndefined();
      expect(modificationEnergyData.getValue()).toBeUndefined();
    });
  });
});
