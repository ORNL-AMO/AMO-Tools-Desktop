import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { EnergyFormComponent } from './energy-form.component';
import { EnergyFormService } from './energy-form.service';
import { ChargeMaterialService } from '../charge-material.service';
import { EnergyData } from '../../../../shared/models/phast/losses/chargeMaterial';
import { Settings } from '../../../../shared/models/settings';
import { OperatingHours } from '../../../../shared/models/operations';
import { FlueGasModalData } from '../../../../shared/models/phast/heatCascading';

@Directive({
  selector: '[bsModal]',
  exportAs: 'bs-modal',
  standalone: false,
})
class BsModalStubDirective {
  show = jasmine.createSpy('show');
  hide = jasmine.createSpy('hide');
}

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

const SETTINGS = {
  unitsOfMeasure: 'Imperial',
  energyResultUnit: 'MMBtu',
  phastRollupFuelUnit: 'MMBtu',
  phastRollupElectricityUnit: 'kWh',
  phastRollupSteamUnit: 'klb',
} as Settings;

const ENERGY_UNITS: { [source: string]: string } = { Fuel: 'MMBtu', Electricity: 'kWh', Steam: 'klb' };

function makeEnergyData(overrides: Partial<EnergyData> = {}): EnergyData {
  return { energySourceType: 'Fuel', fuelCost: 3.5, hoursPerYear: 8000, availableHeat: 80, ...overrides };
}

type ServiceSpy = jasmine.SpyObj<ChargeMaterialService> & {
  baselineEnergyData: BehaviorSubject<EnergyData>;
  modificationEnergyData: BehaviorSubject<EnergyData>;
  energySourceType: BehaviorSubject<string>;
  resetData: BehaviorSubject<boolean>;
  generateExample: BehaviorSubject<boolean>;
  modalOpen: BehaviorSubject<boolean>;
  currentField: BehaviorSubject<string>;
};

function makeServiceSpy(): ServiceSpy {
  const spy = jasmine.createSpyObj('ChargeMaterialService', ['getAnnualEnergyUnit']) as ServiceSpy;
  spy.getAnnualEnergyUnit.and.callFake((source: string) => ENERGY_UNITS[source]);
  spy.baselineEnergyData = new BehaviorSubject(makeEnergyData());
  spy.modificationEnergyData = new BehaviorSubject(makeEnergyData());
  spy.energySourceType = new BehaviorSubject('Fuel');
  spy.resetData = new BehaviorSubject(undefined);
  spy.generateExample = new BehaviorSubject(undefined);
  spy.modalOpen = new BehaviorSubject(false);
  spy.currentField = new BehaviorSubject('default');
  return spy;
}

describe('EnergyFormComponent (charge material)', () => {
  let fixture: ComponentFixture<EnergyFormComponent>;
  let component: EnergyFormComponent;
  let service: ServiceSpy;
  let energyFormService: EnergyFormService;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function text(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function sourceButton(label: string): HTMLButtonElement {
    const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button.toggle-btn'));
    return buttons.find(b => b.textContent.trim() === label);
  }

  function formGroupFor(controlName: string): HTMLElement {
    return query(`input[formControlName="${controlName}"]`).closest('.form-group') as HTMLElement;
  }

  // Text of each element shown inside the field's label, in order.
  function labelParts(controlName: string): string[] {
    return Array.from(formGroupFor(controlName).querySelector('label').children).map(c => text(c));
  }

  function errorText(controlName: string): string | null {
    const error = formGroupFor(controlName).querySelector('.alert-danger');
    return error ? text(error) : null;
  }

  function setDirtyValue(controlName: string, value: any): void {
    const control = component.energyForm.controls[controlName];
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  function createComponent(isBaseline: boolean, selected: boolean = true): void {
    fixture = TestBed.createComponent(EnergyFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', SETTINGS);
    fixture.componentRef.setInput('isBaseline', isBaseline);
    fixture.componentRef.setInput('selected', selected);
    fixture.componentRef.setInput('operatingHours', { hoursPerYear: 8760 } as OperatingHours);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = makeServiceSpy();
    await TestBed.configureTestingModule({
      declarations: [EnergyFormComponent, BsModalStubDirective, SettingsLabelStubPipe],
      imports: [ReactiveFormsModule],
      providers: [
        UntypedFormBuilder,
        EnergyFormService,
        { provide: ChargeMaterialService, useValue: service },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    energyFormService = TestBed.inject(EnergyFormService);
  });

  describe('initialization', () => {
    it('builds the baseline form from baseline energy data and publishes its source', () => {
      service.baselineEnergyData.next(makeEnergyData({ energySourceType: 'Steam', fuelCost: 9 }));
      createComponent(true);
      expect(component.idString).toBe('baseline_0');
      expect(component.energyForm.controls.fuelCost.value).toBe(9);
      expect(component.energyUnit).toBe('klb');
      expect(service.energySourceType.getValue()).toBe('Steam');
    });

    it('builds the modification form and follows the baseline energy source', () => {
      service.energySourceType.next('Electricity');
      createComponent(false);
      expect(component.idString).toBe('modification_0');
      expect(component.energyForm.controls.energySourceType.value).toBe('Electricity');
      expect(component.energyUnit).toBe('kWh');
      expect(service.modificationEnergyData.getValue().energySourceType).toBe('Electricity');
    });

    it('uses a default form when there is no energy data', () => {
      service.baselineEnergyData.next(undefined);
      createComponent(true);
      expect(component.energyForm.controls.hoursPerYear.value).toBe(8760);
      expect(component.energyForm.controls.availableHeat.value).toBe(100);
    });

    it('disables the form when not selected', () => {
      createComponent(true, false);
      expect(component.energyForm.disabled).toBeTrue();
    });
  });

  describe('reactive observers', () => {
    it('updates the modification energy source when the baseline source changes', () => {
      createComponent(false);
      service.energySourceType.next('Steam');
      expect(component.energyForm.controls.energySourceType.value).toBe('Steam');
      expect(service.modificationEnergyData.getValue().energySourceType).toBe('Steam');
    });

    it('rebuilds the form on reset', () => {
      createComponent(true);
      service.baselineEnergyData.next(makeEnergyData({ fuelCost: 42 }));
      service.resetData.next(true);
      expect(component.energyForm.controls.fuelCost.value).toBe(42);
    });
  });

  describe('calculation triggers', () => {
    it('pushes baseline form values to the baseline energy data', () => {
      createComponent(true);
      component.energyForm.controls.fuelCost.setValue(7);
      component.calculate();
      expect(service.baselineEnergyData.getValue().fuelCost).toBe(7);
      component.energyForm.controls.fuelCost.setValue(8);
      component.calculate();
      expect(service.baselineEnergyData.getValue().fuelCost).toBe(8);
    });

    it('pushes modification form values to the modification energy data', () => {
      createComponent(false);
      component.energyForm.controls.hoursPerYear.setValue(4000);
      component.calculate();
      expect(service.modificationEnergyData.getValue().hoursPerYear).toBe(4000);
    });

    it('applies operating hours from the modal', () => {
      createComponent(true);
      component.openOperatingHoursModal();
      component.updateOperatingHours({ hoursPerYear: 5000 } as OperatingHours);
      expect(service.operatingHours).toEqual({ hoursPerYear: 5000 } as OperatingHours);
      expect(service.baselineEnergyData.getValue().hoursPerYear).toBe(5000);
      expect(component.showOperatingHoursModal).toBeFalse();
    });

    it('applies the rounded available heat from the flue gas modal', () => {
      createComponent(true);
      component.initFlueGasModal();
      component.hideFlueGasModal({ calculatedAvailableHeat: 72.345 } as FlueGasModalData);
      expect(component.energyForm.controls.availableHeat.value).toBe(72.3);
      expect(service.baselineEnergyData.getValue().availableHeat).toBe(72.3);
      expect(service.modalOpen.getValue()).toBeFalse();
    });
  });

  describe('template visibility: energy source buttons', () => {
    it('enables every source button on the baseline', () => {
      createComponent(true);
      ['Fuel', 'Electrotechnology', 'Steam-based'].forEach(label => expect(sourceButton(label).disabled).toBeFalse());
    });

    it('enables only the active source on the modification', () => {
      service.energySourceType.next('Steam');
      createComponent(false);
      expect(sourceButton('Steam-based').disabled).toBeFalse();
      expect(sourceButton('Fuel').disabled).toBeTrue();
      expect(sourceButton('Electrotechnology').disabled).toBeTrue();
    });
  });

  describe('template visibility: source-dependent labels', () => {
    const CASES: Array<{ source: string; costLabel: string; heatLabel: string; calculateEnabled: boolean }> = [
      { source: 'Fuel', costLabel: 'Fuel Cost', heatLabel: 'Available Heat', calculateEnabled: true },
      { source: 'Steam', costLabel: 'Fuel Cost', heatLabel: 'Boiler Efficiency', calculateEnabled: true },
      { source: 'Electricity', costLabel: 'Energy Cost', heatLabel: 'System Efficiency', calculateEnabled: false },
    ];

    CASES.forEach(({ source, costLabel, heatLabel, calculateEnabled }) => {
      it(`shows ${source} labels`, () => {
        service.baselineEnergyData.next(makeEnergyData({ energySourceType: source }));
        createComponent(true);
        expect(labelParts('fuelCost')).toEqual([costLabel]);
        expect(labelParts('availableHeat')).toEqual([heatLabel, 'Calculate']);
        const links = formGroupFor('availableHeat').querySelectorAll('label a');
        expect(links.length).toBe(1);
        expect(links[0].classList.contains('click-link')).toBe(calculateEnabled);
        expect(links[0].classList.contains('disabled')).toBe(!calculateEnabled);
      });
    });

    it('switches labels when the source changes', () => {
      createComponent(true);
      component.setEnergySource('Electricity');
      fixture.detectChanges();
      expect(labelParts('fuelCost')).toEqual(['Energy Cost']);
      expect(labelParts('availableHeat')).toEqual(['System Efficiency', 'Calculate']);
    });
  });

  describe('template visibility: validation messages', () => {
    beforeEach(() => createComponent(true));

    it('shows no errors for valid values', () => {
      expect(fixture.nativeElement.querySelectorAll('.alert-danger').length).toBe(0);
    });

    it('shows no error for an invalid but pristine value', () => {
      component.energyForm.controls.hoursPerYear.setValue(null);
      fixture.detectChanges();
      expect(errorText('hoursPerYear')).toBeNull();
    });

    const ERROR_CASES: Array<{ control: string; value: any; message: string }> = [
      { control: 'hoursPerYear', value: null, message: 'Value required.' },
      { control: 'hoursPerYear', value: 9000, message: `Value can't be greater than 8760.` },
      { control: 'hoursPerYear', value: -1, message: `Value can't be less than 0.` },
      { control: 'fuelCost', value: null, message: 'Value Required' },
      { control: 'availableHeat', value: null, message: 'Value Required' },
      { control: 'availableHeat', value: 0, message: 'Value must be greater than than 0.' },
      { control: 'availableHeat', value: 101, message: `Value can't be greater than 100%.` },
    ];

    ERROR_CASES.forEach(({ control, value, message }) => {
      it(`shows "${message}" for ${control} = ${value}`, () => {
        setDirtyValue(control, value);
        expect(errorText(control)).toBe(message);
      });
    });
  });

  describe('template visibility: modals', () => {
    beforeEach(() => createComponent(true));

    it('hides the operating hours modal by default and shows it when opened', () => {
      expect(query('app-operating-hours-modal')).toBeNull();
      component.openOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('renders the flue gas modal content only while open', () => {
      expect(query('app-flue-gas-modal')).toBeNull();
      component.initFlueGasModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-modal')).not.toBeNull();
      expect(service.modalOpen.getValue()).toBeTrue();
      component.hideFlueGasModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-modal')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form and following the source after destroy', () => {
      createComponent(false);
      const getEnergyForm = spyOn(energyFormService, 'getEnergyForm').and.callThrough();
      fixture.destroy();
      service.resetData.next(true);
      service.energySourceType.next('Steam');
      expect(getEnergyForm).not.toHaveBeenCalled();
      expect(component.energyForm.controls.energySourceType.value).toBe('Fuel');
    });
  });
});
