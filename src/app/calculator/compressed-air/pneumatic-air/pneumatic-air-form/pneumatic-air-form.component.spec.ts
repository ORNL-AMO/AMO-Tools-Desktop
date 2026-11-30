import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PneumaticAirFormComponent } from './pneumatic-air-form.component';
import { PneumaticAirRequirementInput, PneumaticAirRequirementOutput } from '../../../../shared/models/standalone';
import { Settings } from '../../../../shared/models/settings';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeInput(pistonType: number = 0): PneumaticAirRequirementInput {
  return {
    pistonType: pistonType,
    cylinderDiameter: 6,
    cylinderStroke: 4,
    pistonRodDiameter: 1,
    airPressure: 90,
    cyclesPerMinute: 10
  };
}

function makeOutput(): PneumaticAirRequirementOutput {
  return {
    volumeAirIntakePiston: 1.25,
    airRequirementPneumaticCylinder: 12.5,
    compressionRatio: 7.12
  };
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('PneumaticAirFormComponent', () => {
  let component: PneumaticAirFormComponent;
  let fixture: ComponentFixture<PneumaticAirFormComponent>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getUnits(inputId: string): Array<string> {
    const group = query(`#${inputId}`).closest('.input-group');
    return Array.from(group.querySelectorAll('.units')).map((el: HTMLElement) => normalize(el.textContent));
  }

  function getResultGroups(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.form-section.pt-1 .form-group'));
  }

  function getResultUnits(index: number): Array<string> {
    return Array.from(getResultGroups()[index].querySelectorAll('.text-center strong'))
      .slice(1)
      .map((el: HTMLElement) => normalize(el.textContent));
  }

  function createComponent(settings: Settings = IMPERIAL_SETTINGS, inputs: PneumaticAirRequirementInput = makeInput()): void {
    fixture = TestBed.createComponent(PneumaticAirFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('inputs', inputs);
    fixture.componentRef.setInput('outputs', makeOutput());
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [PneumaticAirFormComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('piston type options', () => {
    it('renders one option per piston type', () => {
      createComponent();
      const options = Array.from(fixture.nativeElement.querySelectorAll('#pistonType option'))
        .map((el: HTMLElement) => normalize(el.textContent));
      expect(options).toEqual(['Single Acting', 'Double Acting']);
    });
  });

  describe('template visibility', () => {
    it('hides the piston rod diameter for a single acting piston', () => {
      createComponent(IMPERIAL_SETTINGS, makeInput(0));
      expect(query('#pistonRodDiameter')).toBeNull();
    });

    it('shows the piston rod diameter for a double acting piston', () => {
      createComponent(IMPERIAL_SETTINGS, makeInput(1));
      expect(query('#pistonRodDiameter')).not.toBeNull();
    });

    it('shows the piston rod diameter after the piston type changes to double acting', () => {
      createComponent(IMPERIAL_SETTINGS, makeInput(0));
      component.inputs.pistonType = 1;
      fixture.detectChanges();
      expect(query('#pistonRodDiameter')).not.toBeNull();
    });
  });

  describe('input units', () => {
    const CASES: Array<{ settings: Settings, label: string, length: string, pressure: string }> = [
      { settings: IMPERIAL_SETTINGS, label: 'Imperial', length: 'in', pressure: 'psi' },
      { settings: METRIC_SETTINGS, label: 'Metric', length: 'cm', pressure: 'kPa' },
    ];

    CASES.forEach(testCase => {
      it(`renders ${testCase.label} units on each input`, () => {
        createComponent(testCase.settings, makeInput(1));
        expect(getUnits('cylinderDiameter')).toEqual([testCase.length]);
        expect(getUnits('cylinderStroke')).toEqual([testCase.length]);
        expect(getUnits('pistonRodDiameter')).toEqual([testCase.length]);
        expect(getUnits('airPressure')).toEqual([testCase.pressure]);
        expect(getUnits('cyclesPerMinute')).toEqual(['stroke']);
      });
    });

    it('renders no length units and psi pressure for other unit systems', () => {
      createComponent({ unitsOfMeasure: 'Custom' } as Settings, makeInput(1));
      expect(getUnits('cylinderDiameter')).toEqual([]);
      expect(getUnits('cylinderStroke')).toEqual([]);
      expect(getUnits('pistonRodDiameter')).toEqual([]);
      expect(getUnits('airPressure')).toEqual(['psi']);
    });
  });

  describe('results', () => {
    it('renders the output values', () => {
      createComponent();
      const values = getResultGroups().map(group => normalize(group.querySelector('.text-center strong').textContent));
      expect(values).toEqual(['1.25', '12.5', '7.12']);
    });

    it('renders Imperial volume units', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(getResultUnits(0)).toEqual(['ft3']);
      expect(getResultUnits(1)).toEqual(['ft3']);
      expect(getResultUnits(2)).toEqual([]);
    });

    it('renders Metric volume units', () => {
      createComponent(METRIC_SETTINGS);
      expect(getResultUnits(0)).toEqual(['m3']);
      expect(getResultUnits(1)).toEqual(['m3']);
      expect(getResultUnits(2)).toEqual([]);
    });
  });

  describe('user actions', () => {
    it('emits the inputs when a value changes', async () => {
      createComponent();
      await fixture.whenStable();
      const calculateSpy = jasmine.createSpy('calculate');
      component.calculate.subscribe(calculateSpy);
      const input = query('#cylinderDiameter') as HTMLInputElement;
      input.value = '8';
      input.dispatchEvent(new Event('input'));
      expect(calculateSpy).toHaveBeenCalledOnceWith(component.inputs);
      expect(component.inputs.cylinderDiameter).toBe(8);
    });

    it('emits the focused field name', () => {
      createComponent();
      const fieldSpy = jasmine.createSpy('emitChangeField');
      component.emitChangeField.subscribe(fieldSpy);
      component.changeField('airPressure');
      expect(fieldSpy).toHaveBeenCalledOnceWith('airPressure');
    });
  });
});
