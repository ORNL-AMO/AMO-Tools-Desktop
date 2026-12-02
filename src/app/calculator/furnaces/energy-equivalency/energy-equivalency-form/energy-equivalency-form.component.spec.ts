import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { EnergyEquivalencyFormComponent } from './energy-equivalency-form.component';
import { EnergyEquivalencyService } from '../energy-equivalency.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { EnergyEquivalencyElectricOutput, EnergyEquivalencyFuelOutput } from '../../../../shared/models/phast/energyEquivalency';

function makeSettings(phastRollupElectricityUnit: string = 'kWh'): Settings {
  return { unitsOfMeasure: 'Imperial', phastRollupFuelUnit: 'MMBtu', phastRollupElectricityUnit } as Settings;
}

describe('EnergyEquivalencyFormComponent', () => {
  let component: EnergyEquivalencyFormComponent;
  let fixture: ComponentFixture<EnergyEquivalencyFormComponent>;

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  function errorTexts(inputId: string): Array<string> {
    const alert = query(`#${inputId}`).closest('.form-group').querySelector('.alert-danger');
    if (!alert) {
      return [];
    }
    return Array.from(alert.querySelectorAll('span')).map((span: HTMLElement) => span.textContent.replace(/\s+/g, ' ').trim());
  }

  function outputText(formIndex: number): string {
    const groups = fixture.nativeElement.querySelectorAll('form')[formIndex].querySelectorAll('.form-group');
    return groups[groups.length - 1].querySelector('div').textContent.replace(/\s+/g, ' ').trim();
  }

  function heatInputUnits(): Array<string> {
    return Array.from(query('#electricalHeatInput3').parentElement.querySelectorAll('.input-group-addon.units'))
      .map((span: HTMLElement) => span.textContent.trim());
  }

  function createComponent(settings: Settings = makeSettings(),
    electricOutput: EnergyEquivalencyElectricOutput = { electricalHeatInput: 0 },
    fuelOutput: EnergyEquivalencyFuelOutput = { fuelFiredHeatInput: 0 }) {
    fixture = TestBed.createComponent(EnergyEquivalencyFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('energyEquivalencyElectricOutput', electricOutput);
    fixture.componentRef.setInput('energyEquivalencyFuelOutput', fuelOutput);
    fixture.detectChanges();
  }

  function setInvalid(form: 'formElectric' | 'formFuel', controlName: string, value: any) {
    const control = component[form].controls[controlName];
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [EnergyEquivalencyFormComponent],
      imports: [ReactiveFormsModule],
      providers: [EnergyEquivalencyService, ConvertUnitsService, UntypedFormBuilder],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('builds zeroed electric and fuel forms', () => {
      createComponent();
      expect(component.formElectric.getRawValue()).toEqual({ fuelFiredEfficiency: 0, electricallyHeatedEfficiency: 0, fuelFiredHeatInput: 0 });
      expect(component.formFuel.getRawValue()).toEqual({ fuelFiredEfficiency: 0, electricallyHeatedEfficiency: 0, electricalHeatInput: 0 });
    });
  });

  describe('user actions', () => {
    it('emits electric inputs on calculate', () => {
      createComponent();
      const emitted = [];
      component.updateElectric.subscribe(value => emitted.push(value));
      component.formElectric.patchValue({ fuelFiredEfficiency: 60, electricallyHeatedEfficiency: 90, fuelFiredHeatInput: 10 });
      component.calcElectric();
      expect(emitted).toEqual([{ fuelFiredEfficiency: 60, electricallyHeatedEfficiency: 90, fuelFiredHeatInput: 10 }]);
    });

    it('emits fuel inputs on calculate', () => {
      createComponent();
      const emitted = [];
      component.updateFuel.subscribe(value => emitted.push(value));
      component.formFuel.patchValue({ fuelFiredEfficiency: 60, electricallyHeatedEfficiency: 90, electricalHeatInput: 1800 });
      component.calcFuel();
      expect(emitted).toEqual([{ fuelFiredEfficiency: 60, electricallyHeatedEfficiency: 90, electricalHeatInput: 1800 }]);
    });

    it('emits the focused field and resets it on focus out', () => {
      createComponent();
      const emitted = [];
      component.changeField.subscribe(value => emitted.push(value));
      component.focusField('fuelFiredEfficiency');
      component.focusOut();
      expect(emitted).toEqual(['fuelFiredEfficiency', 'default']);
    });
  });

  describe('template visibility: units', () => {
    it('shows kW for kWh electricity settings', () => {
      createComponent(makeSettings('kWh'), { electricalHeatInput: 1800 });
      expect(heatInputUnits()).toEqual(['kW']);
      expect(outputText(0)).toBe('1,800.00 kW');
    });

    it('shows the electricity unit per hour for other settings', () => {
      createComponent(makeSettings('MMBtu'), { electricalHeatInput: 12.346 });
      expect(heatInputUnits()).toEqual(['MMBtu/hr']);
      expect(outputText(0)).toBe('12.35 MMBtu/hr');
    });
  });

  describe('template visibility: outputs', () => {
    it('shows dashes for empty outputs', () => {
      createComponent();
      expect(outputText(0)).toBe('— —');
      expect(outputText(1)).toBe('— —');
    });

    it('shows the fuel-fired heat input output', () => {
      createComponent(makeSettings(), { electricalHeatInput: 0 }, { fuelFiredHeatInput: 6.5 });
      expect(outputText(1)).toBe('06.50 MMBtu/hr');
    });

    it('updates outputs when inputs change', () => {
      createComponent();
      fixture.componentRef.setInput('energyEquivalencyElectricOutput', { electricalHeatInput: 20 });
      fixture.componentRef.setInput('energyEquivalencyFuelOutput', { fuelFiredHeatInput: 30 });
      fixture.detectChanges();
      expect(outputText(0)).toBe('20.00 kW');
      expect(outputText(1)).toBe('30.00 MMBtu/hr');
    });
  });

  describe('template visibility: validation messages', () => {
    it('shows no errors for the initial values', () => {
      createComponent();
      ['fuelFiredEfficiency1', 'electricallyHeatedEfficiency1', 'fuelFiredHeatInput1',
        'electricallyHeatedEfficiency2', 'fuelFiredEfficiency2', 'electricalHeatInput3']
        .forEach(id => expect(errorTexts(id)).toEqual([]));
    });

    it('hides errors on invalid but pristine controls', () => {
      createComponent();
      component.formElectric.controls.fuelFiredEfficiency.setValue(200);
      fixture.detectChanges();
      expect(errorTexts('fuelFiredEfficiency1')).toEqual([]);
    });

    const errorCases: Array<{ form: 'formElectric' | 'formFuel', control: string, id: string, value: number, errors: Array<string> }> = [
      { form: 'formElectric', control: 'fuelFiredEfficiency', id: 'fuelFiredEfficiency1', value: null, errors: ['Value required.'] },
      { form: 'formElectric', control: 'fuelFiredEfficiency', id: 'fuelFiredEfficiency1', value: -1, errors: ['Value cannot not be lower than 0.'] },
      { form: 'formElectric', control: 'fuelFiredEfficiency', id: 'fuelFiredEfficiency1', value: 101, errors: ['Value cannot not be greater than 100.'] },
      { form: 'formElectric', control: 'electricallyHeatedEfficiency', id: 'electricallyHeatedEfficiency1', value: null, errors: ['Value required.'] },
      { form: 'formElectric', control: 'electricallyHeatedEfficiency', id: 'electricallyHeatedEfficiency1', value: -1, errors: ['Value cannot not be lower than 0.'] },
      { form: 'formElectric', control: 'electricallyHeatedEfficiency', id: 'electricallyHeatedEfficiency1', value: 101, errors: ['Value cannot not be greater than 100.'] },
      { form: 'formElectric', control: 'fuelFiredHeatInput', id: 'fuelFiredHeatInput1', value: null, errors: ['Value required.'] },
      { form: 'formElectric', control: 'fuelFiredHeatInput', id: 'fuelFiredHeatInput1', value: -1, errors: ['Value cannot not be lower than 0.'] },
      { form: 'formFuel', control: 'electricallyHeatedEfficiency', id: 'electricallyHeatedEfficiency2', value: null, errors: ['Value required.'] },
      { form: 'formFuel', control: 'electricallyHeatedEfficiency', id: 'electricallyHeatedEfficiency2', value: -1, errors: ['Value cannot not be lower than 0.'] },
      { form: 'formFuel', control: 'electricallyHeatedEfficiency', id: 'electricallyHeatedEfficiency2', value: 101, errors: ['Value cannot not be greater than 100.'] },
      { form: 'formFuel', control: 'fuelFiredEfficiency', id: 'fuelFiredEfficiency2', value: null, errors: ['Value required.'] },
      { form: 'formFuel', control: 'fuelFiredEfficiency', id: 'fuelFiredEfficiency2', value: -1, errors: ['Value cannot not be lower than 0.'] },
      { form: 'formFuel', control: 'fuelFiredEfficiency', id: 'fuelFiredEfficiency2', value: 101, errors: ['Value cannot not be greater than 100.'] },
      { form: 'formFuel', control: 'electricalHeatInput', id: 'electricalHeatInput3', value: null, errors: ['Value required.'] },
      { form: 'formFuel', control: 'electricalHeatInput', id: 'electricalHeatInput3', value: -1, errors: ['Value cannot not be lower than 0.'] },
    ];
    errorCases.forEach(({ form, control, id, value, errors }) => {
      it(`shows "${errors[0]}" for ${form}.${control} = ${value}`, () => {
        createComponent();
        setInvalid(form, control, value);
        expect(errorTexts(id)).toEqual(errors);
      });
    });
  });
});
