import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { EnergyFormComponent } from './energy-form.component';
import { CoolingService } from '../cooling.service';
import { EnergyFormService } from '../../charge-material/energy-form/energy-form.service';
import { Settings } from '../../../../shared/models/settings';
import { EnergyData } from '../../../../shared/models/phast/losses/chargeMaterial';
import { OperatingHours } from '../../../../shared/models/operations';
import { FlueGasModalData } from '../../../../shared/models/phast/heatCascading';

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

// Stands in for ngx-bootstrap's ModalDirective so `#flueGasModal="bs-modal"` resolves.
@Directive({
  selector: '[bsModal]',
  exportAs: 'bs-modal',
  standalone: false,
})
class BsModalStubDirective {
  show = jasmine.createSpy('show');
  hide = jasmine.createSpy('hide');
}

const SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

function makeEnergyData(overrides: Partial<EnergyData> = {}): EnergyData {
  return { energySourceType: 'Fuel', fuelCost: 3.99, hoursPerYear: 8760, availableHeat: 100, ...overrides };
}

function makeCoolingService(baselineEnergy?: EnergyData, modificationEnergy?: EnergyData, energySourceType?: string) {
  const service = jasmine.createSpyObj('CoolingService', ['getAnnualEnergyUnit'], {
    baselineEnergyData: new BehaviorSubject<EnergyData>(baselineEnergy),
    modificationEnergyData: new BehaviorSubject<EnergyData>(modificationEnergy),
    energySourceType: new BehaviorSubject<string>(energySourceType),
    resetData: new BehaviorSubject<boolean>(undefined),
    generateExample: new BehaviorSubject<boolean>(undefined),
    currentField: new BehaviorSubject<string>('default'),
    modalOpen: new BehaviorSubject<boolean>(false),
  });
  service.getAnnualEnergyUnit.and.callFake((source: string) => source == 'Electricity' ? 'kWh' : 'MMBtu');
  return service;
}

describe('EnergyFormComponent (cooling)', () => {
  let component: EnergyFormComponent;
  let fixture: ComponentFixture<EnergyFormComponent>;
  let coolingService: any;

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  function errorTexts(controlName: string): Array<string> {
    const input: HTMLElement = query(`[formControlName="${controlName}"]`);
    const alert = input.closest('.form-group').querySelector('.alert-danger');
    if (!alert) {
      return [];
    }
    return Array.from(alert.querySelectorAll('span')).map((span: HTMLElement) => span.textContent.replace(/\s+/g, ' ').trim());
  }

  function labelText(forPrefix: string): string {
    return query(`label[for^="${forPrefix}"]`).textContent.replace(/\s+/g, ' ').trim();
  }

  function sourceButton(text: string): HTMLButtonElement {
    return Array.from(fixture.nativeElement.querySelectorAll('button.toggle-btn'))
      .find((b: HTMLButtonElement) => b.textContent.trim() == text) as HTMLButtonElement;
  }

  function setInvalid(controlName: string, value: any) {
    const control = component.energyForm.controls[controlName];
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  async function setup(isBaseline: boolean = true, baselineEnergy: EnergyData = makeEnergyData(),
    modificationEnergy?: EnergyData, energySourceType?: string) {
    coolingService = makeCoolingService(baselineEnergy, modificationEnergy, energySourceType);
    await TestBed.configureTestingModule({
      declarations: [EnergyFormComponent, SettingsLabelStubPipe, BsModalStubDirective],
      imports: [ReactiveFormsModule],
      providers: [
        EnergyFormService,
        UntypedFormBuilder,
        { provide: CoolingService, useValue: coolingService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(EnergyFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', SETTINGS);
    fixture.componentRef.setInput('isBaseline', isBaseline);
    fixture.componentRef.setInput('selected', true);
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('builds the baseline form from baseline energy data and publishes its source', async () => {
      await setup(true, makeEnergyData({ energySourceType: 'Steam', fuelCost: 5 }));
      expect(component.idString).toBe('baseline_0');
      expect(component.energyForm.getRawValue()).toEqual(makeEnergyData({ energySourceType: 'Steam', fuelCost: 5 }));
      expect(coolingService.energySourceType.getValue()).toBe('Steam');
      expect(component.energyUnit).toBe('MMBtu');
    });

    it('builds a default form when no energy data exists', async () => {
      await setup(true, null);
      expect(component.energyForm.controls.energySourceType.value).toBe('Fuel');
      expect(component.energyForm.controls.hoursPerYear.value).toBe(8760);
      expect(coolingService.baselineEnergyData.getValue()).toEqual({ energySourceType: 'Fuel', hoursPerYear: 8760, fuelCost: '', availableHeat: 100 });
    });

    it('builds the modification form and follows the baseline energy source', async () => {
      await setup(false, makeEnergyData(), makeEnergyData(), 'Electricity');
      expect(component.idString).toBe('modification_0');
      expect(component.energyForm.controls.energySourceType.value).toBe('Electricity');
      expect(component.energyUnit).toBe('kWh');
      expect(coolingService.modificationEnergyData.getValue().energySourceType).toBe('Electricity');

      coolingService.energySourceType.next('Steam');
      expect(component.energyForm.controls.energySourceType.value).toBe('Steam');
    });

    it('rebuilds the form on reset and example generation', async () => {
      await setup();
      coolingService.baselineEnergyData.next(makeEnergyData({ fuelCost: 9 }));
      coolingService.resetData.next(true);
      expect(component.energyForm.controls.fuelCost.value).toBe(9);

      coolingService.baselineEnergyData.next(makeEnergyData({ fuelCost: 12 }));
      coolingService.generateExample.next(true);
      expect(component.energyForm.controls.fuelCost.value).toBe(12);
    });
  });

  describe('user actions', () => {
    it('sets the baseline energy source, unit, and recalculates', async () => {
      await setup();
      component.setEnergySource('Electricity');
      expect(component.energyForm.controls.energySourceType.value).toBe('Electricity');
      expect(component.energyUnit).toBe('kWh');
      expect(coolingService.energySourceType.getValue()).toBe('Electricity');
      expect(coolingService.baselineEnergyData.getValue().energySourceType).toBe('Electricity');
    });

    it('pushes modification energy data on calculate', async () => {
      await setup(false, makeEnergyData(), makeEnergyData(), 'Fuel');
      component.energyForm.controls.fuelCost.setValue(7);
      component.calculate();
      expect(coolingService.modificationEnergyData.getValue().fuelCost).toBe(7);
    });

    it('applies operating hours from the modal', async () => {
      await setup();
      component.openOperatingHoursModal();
      component.updateOperatingHours({ hoursPerYear: 4000 } as OperatingHours);
      expect(coolingService.operatingHours).toEqual({ hoursPerYear: 4000 } as OperatingHours);
      expect(component.energyForm.controls.hoursPerYear.value).toBe(4000);
      expect(coolingService.baselineEnergyData.getValue().hoursPerYear).toBe(4000);
      expect(component.showOperatingHoursModal).toBeFalse();
    });

    it('opens the flue gas modal', async () => {
      await setup();
      component.initFlueGasModal();
      expect(component.showFlueGasModal).toBeTrue();
      expect(coolingService.modalOpen.getValue()).toBeTrue();
      expect(component.flueGasModal.show).toHaveBeenCalled();
    });

    it('applies the rounded available heat when the flue gas modal closes with data', async () => {
      await setup();
      component.initFlueGasModal();
      component.hideFlueGasModal({ calculatedAvailableHeat: 81.267 } as FlueGasModalData);
      expect(component.energyForm.controls.availableHeat.value).toBe(81.3);
      expect(coolingService.baselineEnergyData.getValue().availableHeat).toBe(81.3);
      expect(component.flueGasModal.hide).toHaveBeenCalled();
      expect(component.showFlueGasModal).toBeFalse();
      expect(coolingService.modalOpen.getValue()).toBeFalse();
    });

    it('keeps available heat when the flue gas modal closes without data', async () => {
      await setup();
      component.hideFlueGasModal();
      expect(component.energyForm.controls.availableHeat.value).toBe(100);
    });

    it('publishes the focused field', async () => {
      await setup();
      component.focusField('fuelCost');
      expect(coolingService.currentField.getValue()).toBe('fuelCost');
    });
  });

  describe('form state', () => {
    it('disables and re-enables the form when selection changes', async () => {
      await setup();
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.energyForm.disabled).toBeTrue();
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.energyForm.enabled).toBeTrue();
    });
  });

  describe('template visibility: energy source labels', () => {
    const sourceCases = [
      { source: 'Fuel', costLabel: 'Fuel Cost', heatLabel: 'Available Heat Calculate', calculateEnabled: true },
      { source: 'Steam', costLabel: 'Fuel Cost', heatLabel: 'Boiler Efficiency Calculate', calculateEnabled: true },
      { source: 'Electricity', costLabel: 'Energy Cost', heatLabel: 'System Efficiency Calculate', calculateEnabled: false },
    ];
    sourceCases.forEach(({ source, costLabel, heatLabel, calculateEnabled }) => {
      it(`shows ${source} labels`, async () => {
        await setup(true, makeEnergyData({ energySourceType: source }));
        expect(labelText('fuelCost')).toBe(costLabel);
        expect(labelText('availableHeat')).toBe(heatLabel);
        const calculateLinks: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('#materialHelp'));
        expect(calculateLinks.length).toBe(1);
        expect(calculateLinks[0].classList.contains('click-link')).toBe(calculateEnabled);
        expect(calculateLinks[0].classList.contains('disabled')).toBe(!calculateEnabled);
      });
    });

    it('disables non-matching energy sources in the modification', async () => {
      await setup(false, makeEnergyData(), makeEnergyData(), 'Fuel');
      expect(sourceButton('Fuel').disabled).toBeFalse();
      expect(sourceButton('Electrotechnology').disabled).toBeTrue();
      expect(sourceButton('Steam-based').disabled).toBeTrue();
    });
  });

  describe('template visibility: validation messages', () => {
    it('shows no errors for valid pristine values', async () => {
      await setup();
      ['hoursPerYear', 'fuelCost', 'availableHeat'].forEach(name => expect(errorTexts(name)).toEqual([]));
    });

    it('hides errors on invalid but pristine controls', async () => {
      await setup();
      component.energyForm.controls.hoursPerYear.setValue(9000);
      fixture.detectChanges();
      expect(errorTexts('hoursPerYear')).toEqual([]);
    });

    const errorCases = [
      { control: 'hoursPerYear', value: null, errors: ['Value required.'] },
      { control: 'hoursPerYear', value: 9000, errors: ['Value can\'t be greater than 8760.'] },
      { control: 'hoursPerYear', value: -1, errors: ['Value can\'t be less than 0.'] },
      { control: 'fuelCost', value: null, errors: ['Value Required'] },
      { control: 'availableHeat', value: null, errors: ['Value Required'] },
      { control: 'availableHeat', value: 0, errors: ['Value must be greater than than 0.'] },
      { control: 'availableHeat', value: 101, errors: ['Value can\'t be greater than 100%.'] },
    ];
    errorCases.forEach(({ control, value, errors }) => {
      it(`shows ${errors[0]} for ${control} = ${value}`, async () => {
        await setup();
        setInvalid(control, value);
        expect(errorTexts(control)).toEqual(errors);
      });
    });
  });

  describe('template visibility: modals', () => {
    it('hides the operating hours modal until opened', async () => {
      await setup();
      expect(query('app-operating-hours-modal')).toBeNull();
      component.openOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('hides the flue gas modal content until opened', async () => {
      await setup();
      expect(query('app-flue-gas-modal')).toBeNull();
      component.initFlueGasModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-modal')).not.toBeNull();
      component.hideFlueGasModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-modal')).toBeNull();
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form after destroy', async () => {
      await setup();
      const form = component.energyForm;
      fixture.destroy();
      coolingService.resetData.next(true);
      coolingService.generateExample.next(true);
      expect(component.energyForm).toBe(form);
    });

    it('stops following the energy source in the modification after destroy', async () => {
      await setup(false, makeEnergyData(), makeEnergyData(), 'Fuel');
      fixture.destroy();
      coolingService.energySourceType.next('Steam');
      expect(component.energyForm.controls.energySourceType.value).toBe('Fuel');
    });
  });
});
