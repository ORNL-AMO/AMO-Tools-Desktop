import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { EnergyFormComponent } from './energy-form.component';
import { FlueGasService } from '../flue-gas.service';
import { EnergyFormService, FlueGasEnergyData } from '../energy-form.service';
import { Settings } from '../../../../shared/models/settings';
import { OperatingHours } from '../../../../shared/models/operations';

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

function makeEnergyData(overrides: Partial<FlueGasEnergyData> = {}): FlueGasEnergyData {
  return {
    energySourceType: 'Fuel',
    utilityType: 'Natural Gas',
    hoursPerYear: 8000,
    fuelCost: 5,
    availableHeat: 100,
    ...overrides,
  };
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

interface EnergyFormInputs {
  isBaseline?: boolean;
  inTreasureHunt?: boolean;
  method?: string;
  selected?: boolean;
}

// [description, inputs, utility type shown]
const UTILITY_TYPE_CASES: Array<[string, EnergyFormInputs, boolean]> = [
  ['treasure hunt baseline by volume', { inTreasureHunt: true, isBaseline: true, method: 'By Volume' }, true],
  ['outside treasure hunt', { inTreasureHunt: false, isBaseline: true, method: 'By Volume' }, false],
  ['treasure hunt modification', { inTreasureHunt: true, isBaseline: false, method: 'By Volume' }, false],
  ['treasure hunt baseline by mass', { inTreasureHunt: true, isBaseline: true, method: 'By Mass' }, false],
];

describe('EnergyFormComponent (flue gas)', () => {
  let component: EnergyFormComponent;
  let fixture: ComponentFixture<EnergyFormComponent>;
  let flueGasServiceMock: Partial<FlueGasService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getErrorBlock(control: string): HTMLElement | null {
    const input = query(`[formControlName="${control}"]`);
    return input.closest('.form-group').querySelector('.alert-danger');
  }

  function getErrorMessages(control: string): Array<string> {
    const block = getErrorBlock(control);
    return block ? Array.from(block.children).map((span: Element) => collapseWhitespace(span.textContent)) : [];
  }

  function setDirtyValue(control: string, value: number): void {
    component.energyForm.controls[control].setValue(value);
    component.energyForm.controls[control].markAsDirty();
    fixture.detectChanges();
  }

  function createComponent(inputs: EnergyFormInputs = {}): void {
    fixture = TestBed.createComponent(EnergyFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { energyResultUnit: 'MMBtu', fuelCost: 3.5 } as Settings);
    fixture.componentRef.setInput('isBaseline', inputs.isBaseline ?? true);
    fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt ?? false);
    fixture.componentRef.setInput('method', inputs.method ?? 'By Volume');
    fixture.componentRef.setInput('selected', inputs.selected ?? true);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    flueGasServiceMock = {
      baselineEnergyData: new BehaviorSubject<FlueGasEnergyData>(undefined),
      modificationEnergyData: new BehaviorSubject<FlueGasEnergyData>(undefined),
      resetData: new BehaviorSubject<boolean>(undefined),
      generateExample: new BehaviorSubject<boolean>(undefined),
      currentField: new BehaviorSubject<string>('default'),
      operatingHours: undefined,
    };

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [EnergyFormComponent, SettingsLabelStubPipe],
      providers: [
        EnergyFormService,
        UntypedFormBuilder,
        { provide: FlueGasService, useValue: flueGasServiceMock },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('builds a default form with the settings fuel cost when there is no energy data', () => {
      createComponent();
      expect(component.idString).toBe('baseline_0');
      expect(component.energyForm.controls.hoursPerYear.value).toBe(8760);
      expect(component.energyForm.controls.fuelCost.value).toBe(3.5);
    });

    it('builds the form from existing modification energy data', () => {
      flueGasServiceMock.modificationEnergyData.next(makeEnergyData({ hoursPerYear: 4000 }));
      createComponent({ isBaseline: false });
      expect(component.idString).toBe('modification_0');
      expect(component.energyForm.controls.hoursPerYear.value).toBe(4000);
    });

    it('publishes the initial energy data to the baseline subject', () => {
      createComponent();
      expect(flueGasServiceMock.baselineEnergyData.getValue()).toEqual(jasmine.objectContaining({ hoursPerYear: 8760, fuelCost: 3.5 }));
    });
  });

  describe('utility type visibility', () => {
    UTILITY_TYPE_CASES.forEach(([description, inputs, shown]) => {
      it(`${shown ? 'shows' : 'hides'} the utility type for ${description}`, () => {
        createComponent(inputs);
        expect(query('#utilityType') !== null).toBe(shown);
      });
    });
  });

  describe('validation messages', () => {
    beforeEach(() => createComponent());

    it('shows no error blocks for a valid form', () => {
      expect(fixture.nativeElement.querySelectorAll('.alert-danger').length).toBe(0);
    });

    it('hides the hours error block while the control is pristine', () => {
      component.energyForm.controls.hoursPerYear.setValue(null);
      fixture.detectChanges();
      expect(getErrorBlock('hoursPerYear')).toBeNull();
    });

    const HOURS_CASES: Array<[value: number, message: string]> = [
      [null, 'Value required.'],
      [9000, "Value can't be greater than 8760."],
      [-1, "Value can't be less than 0."],
    ];
    HOURS_CASES.forEach(([value, message]) => {
      it(`shows only "${message}" for hours per year ${value}`, () => {
        setDirtyValue('hoursPerYear', value);
        expect(getErrorMessages('hoursPerYear')).toEqual([message]);
      });
    });

    it('shows the fuel cost required message for an empty dirty fuel cost', () => {
      setDirtyValue('fuelCost', null);
      expect(getErrorMessages('fuelCost')).toEqual(['Value Required']);
    });
  });

  describe('operating hours modal', () => {
    beforeEach(() => createComponent());

    it('hides the modal by default', () => {
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('shows the modal when opened and hides it when closed', () => {
      component.openOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('applies saved operating hours, recalculates, and closes the modal', () => {
      component.openOperatingHoursModal();
      component.updateOperatingHours({ hoursPerYear: 6000 } as OperatingHours);
      fixture.detectChanges();
      expect(flueGasServiceMock.operatingHours).toEqual({ hoursPerYear: 6000 } as OperatingHours);
      expect(flueGasServiceMock.baselineEnergyData.getValue().hoursPerYear).toBe(6000);
      expect(query('app-operating-hours-modal')).toBeNull();
    });
  });

  describe('form state', () => {
    it('disables the form when deselected and enables it when selected again', () => {
      createComponent();
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.energyForm.disabled).toBeTrue();
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.energyForm.enabled).toBeTrue();
    });
  });

  describe('reset and example observers', () => {
    it('rebuilds the form when reset data emits', () => {
      createComponent();
      const originalForm = component.energyForm;
      flueGasServiceMock.baselineEnergyData.next(makeEnergyData({ hoursPerYear: 2000 }));
      flueGasServiceMock.resetData.next(true);
      expect(component.energyForm).not.toBe(originalForm);
      expect(component.energyForm.controls.hoursPerYear.value).toBe(2000);
    });

    it('rebuilds the form when generate example emits', () => {
      createComponent();
      flueGasServiceMock.baselineEnergyData.next(makeEnergyData({ hoursPerYear: 3000 }));
      flueGasServiceMock.generateExample.next(true);
      expect(component.energyForm.controls.hoursPerYear.value).toBe(3000);
    });
  });

  describe('user actions', () => {
    it('publishes the focused field', () => {
      createComponent();
      component.focusField('fuelCost');
      expect(flueGasServiceMock.currentField.getValue()).toBe('fuelCost');
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form after destroy', () => {
      createComponent();
      const formBeforeDestroy = component.energyForm;
      fixture.destroy();
      flueGasServiceMock.resetData.next(true);
      expect(component.energyForm).toBe(formBeforeDestroy);
    });
  });
});
