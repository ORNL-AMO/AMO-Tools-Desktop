import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { FlueGasModalComponent } from './flue-gas-modal.component';
import { FlueGasService } from '../flue-gas.service';
import { SettingsDbService } from '../../../../indexedDb/settings-db.service';
import { FlueGas, FlueGasOutput, FlueGasResult } from '../../../../shared/models/phast/losses/flueGas';
import { Settings } from '../../../../shared/models/settings';

function makeResult(overrides: Partial<FlueGasResult> = {}): FlueGasResult {
  return {
    calculatedFlueGasO2: 2.5,
    calculatedExcessAir: 12.25,
    availableHeat: 81.4,
    availableHeatError: undefined,
    ...overrides,
  } as FlueGasResult;
}

function makeOutput(baseline: Partial<FlueGasResult> = {}): FlueGasOutput {
  return { baseline: makeResult(baseline), modification: makeResult() } as FlueGasOutput;
}

function makeVolumeFlueGas(): FlueGas {
  return {
    flueGasType: 'By Volume',
    flueGasByVolume: { fuelTemperature: 70, ambientAirTemp: 60, moistureInAirCombustion: 1.5 },
  } as FlueGas;
}

function makeMassFlueGas(): FlueGas {
  return {
    flueGasType: 'By Mass',
    flueGasByMass: { fuelTemperature: 80, ambientAirTemp: 65, moistureInAirCombustion: 2.5 },
  } as FlueGas;
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const DASHES = '— —';

interface ModalInputs {
  hideSolidLiquidMaterial?: boolean;
  inTreasureHunt?: boolean;
}

describe('FlueGasModalComponent', () => {
  let component: FlueGasModalComponent;
  let fixture: ComponentFixture<FlueGasModalComponent>;
  let flueGasServiceSpy: jasmine.SpyObj<FlueGasService>;
  let baselineData: BehaviorSubject<FlueGas>;
  let modificationData: BehaviorSubject<FlueGas>;
  let output: BehaviorSubject<FlueGasOutput>;
  let currentField: BehaviorSubject<string>;
  const globalSettings = { unitsOfMeasure: 'Imperial' } as Settings;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  // label text -> value cell text(s) under that label
  function getResultValues(label: string): Array<string> {
    const groups: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.form-group.m-0'));
    const group = groups.find((g: HTMLElement) => collapseWhitespace(g.querySelector('label').textContent) === label);
    return Array.from(group.querySelectorAll('div')).map((div: HTMLElement) => collapseWhitespace(div.textContent));
  }

  function getSubmitButton(): HTMLButtonElement {
    return query('.btn-primary.modal-btn') as HTMLButtonElement;
  }

  function createComponent(inputs: ModalInputs = {}): void {
    fixture = TestBed.createComponent(FlueGasModalComponent);
    component = fixture.componentInstance;
    if (inputs.hideSolidLiquidMaterial !== undefined) {
      fixture.componentRef.setInput('hideSolidLiquidMaterial', inputs.hideSolidLiquidMaterial);
    }
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    fixture.detectChanges();
  }

  function emitOutput(baseline: Partial<FlueGasResult>): void {
    output.next(makeOutput(baseline));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    baselineData = new BehaviorSubject<FlueGas>(makeVolumeFlueGas());
    modificationData = new BehaviorSubject<FlueGas>(undefined);
    output = new BehaviorSubject<FlueGasOutput>(makeOutput());
    currentField = new BehaviorSubject<string>('default');
    flueGasServiceSpy = jasmine.createSpyObj('FlueGasService', ['calculate', 'initDefaultEmptyOutput', 'initDefaultEmptyInputs'], {
      baselineData, modificationData, output, currentField,
    });

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [FlueGasModalComponent],
      providers: [
        { provide: FlueGasService, useValue: flueGasServiceSpy },
        { provide: SettingsDbService, useValue: { globalSettings } as Partial<SettingsDbService> },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('uses the global settings and calculates in modal mode', () => {
      createComponent();
      expect(component.settings).toBe(globalSettings);
      expect(flueGasServiceSpy.calculate).toHaveBeenCalledWith(globalSettings, true);
    });

    it('does not reset inputs when baseline data exists', () => {
      createComponent();
      expect(flueGasServiceSpy.initDefaultEmptyInputs).not.toHaveBeenCalled();
    });

    it('initializes empty inputs and output when there is no baseline data', () => {
      baselineData.next(undefined);
      createComponent();
      expect(flueGasServiceSpy.initDefaultEmptyOutput).toHaveBeenCalled();
      expect(flueGasServiceSpy.initDefaultEmptyInputs).toHaveBeenCalled();
    });
  });

  describe('fuel type and form visibility', () => {
    it('shows the fuel type select and the mass form by default', () => {
      createComponent();
      expect(query('#method')).not.toBeNull();
      expect(query('label.group-label')).toBeNull();
      expect(query('app-flue-gas-form-mass')).not.toBeNull();
      expect(query('app-flue-gas-form-volume')).toBeNull();
    });

    it('shows the gas material label and the volume form when solid/liquid materials are hidden', () => {
      createComponent({ hideSolidLiquidMaterial: true });
      expect(query('#method')).toBeNull();
      expect(collapseWhitespace(query('label.group-label').textContent)).toBe('Gas Material');
      expect(query('app-flue-gas-form-volume')).not.toBeNull();
      expect(query('app-flue-gas-form-mass')).toBeNull();
    });

    it('shows the fuel type select with the volume form in treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      expect(query('#method')).not.toBeNull();
      expect(query('app-flue-gas-form-volume')).not.toBeNull();
      expect(query('app-flue-gas-form-mass')).toBeNull();
    });

    it('swaps forms when the method changes', () => {
      createComponent();
      component.method = 'By Volume';
      fixture.detectChanges();
      expect(query('app-flue-gas-form-volume')).not.toBeNull();
      expect(query('app-flue-gas-form-mass')).toBeNull();
    });

    it('resets output when the fuel type changes', () => {
      createComponent();
      flueGasServiceSpy.initDefaultEmptyOutput.calls.reset();
      component.changeFuelType();
      expect(flueGasServiceSpy.initDefaultEmptyOutput).toHaveBeenCalled();
    });
  });

  describe('calculated results', () => {
    beforeEach(() => createComponent());

    it('shows each calculated value', () => {
      expect(getResultValues('O2 In Flue Gas')).toEqual(['2.5 %']);
      expect(getResultValues('Excess Air')).toEqual(['12.25 %']);
      expect(getResultValues('Available Heat')).toEqual(['81.4 %']);
    });

    it('shows dashes for zero values', () => {
      emitOutput({ calculatedFlueGasO2: 0, calculatedExcessAir: 0, availableHeat: 0 });
      expect(getResultValues('O2 In Flue Gas')).toEqual([DASHES]);
      expect(getResultValues('Excess Air')).toEqual([DASHES]);
      expect(getResultValues('Available Heat')).toEqual([DASHES]);
    });

    it('hides the available heat warning when there is no error', () => {
      expect(query('.alert-warning')).toBeNull();
    });

    it('shows the available heat warning when there is an error', () => {
      emitOutput({ availableHeatError: 'Available heat is low' });
      expect(collapseWhitespace(query('.alert-warning').textContent)).toBe('Available heat is low');
    });

    it('enables submit only when there is available heat', () => {
      expect(getSubmitButton().disabled).toBeFalse();
      emitOutput({ availableHeat: 0 });
      expect(getSubmitButton().disabled).toBeTrue();
    });
  });

  describe('user actions', () => {
    beforeEach(() => createComponent());

    it('emits by-volume modal data on submit', () => {
      const emitSpy = spyOn(component.closeModal, 'emit');
      component.setFlueGasData();
      expect(emitSpy).toHaveBeenCalledWith({ calculatedAvailableHeat: 81.4, fuelTempF: 70, ambientAirTempF: 60, combAirMoisturePerc: 1.5 });
    });

    it('emits by-mass modal data on submit', () => {
      baselineData.next(makeMassFlueGas());
      const emitSpy = spyOn(component.closeModal, 'emit');
      component.setFlueGasData();
      expect(emitSpy).toHaveBeenCalledWith({ calculatedAvailableHeat: 81.4, fuelTempF: 80, ambientAirTempF: 65, combAirMoisturePerc: 2.5 });
    });

    it('emits hide on cancel', () => {
      const emitSpy = spyOn(component.hideModal, 'emit');
      component.hideMaterialModal();
      expect(emitSpy).toHaveBeenCalled();
    });

    it('publishes the focused field', () => {
      component.focusField('measurementType');
      expect(currentField.getValue()).toBe('measurementType');
    });
  });

  describe('destroy', () => {
    it('stops recalculating after destroy', () => {
      createComponent();
      fixture.destroy();
      flueGasServiceSpy.calculate.calls.reset();
      baselineData.next(makeVolumeFlueGas());
      modificationData.next(makeVolumeFlueGas());
      expect(flueGasServiceSpy.calculate).not.toHaveBeenCalled();
    });
  });
});
