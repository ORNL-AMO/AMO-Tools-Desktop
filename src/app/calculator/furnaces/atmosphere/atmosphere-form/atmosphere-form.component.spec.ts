import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BehaviorSubject, of } from 'rxjs';
import { AtmosphereFormComponent } from './atmosphere-form.component';
import { AtmosphereService } from '../atmosphere.service';
import { AtmosphereFormService } from '../atmosphere-form.service';
import { AtmosphereDbService } from '../../../../indexedDb/atmosphere-db.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { AtmosphereLoss, AtmosphereLossOutput, AtmosphereLossResults } from '../../../../shared/models/phast/losses/atmosphereLoss';
import { AtmosphereSpecificHeat } from '../../../../shared/models/materials';
import { OperatingHours } from '../../../../shared/models/operations';
import { Settings } from '../../../../shared/models/settings';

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

// Stands in for ngx-bootstrap's ModalDirective so `#specificHeatModal="bs-modal"` resolves.
@Directive({
  selector: '[bsModal]',
  exportAs: 'bs-modal',
  standalone: false,
})
class BsModalStubDirective {
  show = jasmine.createSpy('show');
  hide = jasmine.createSpy('hide');
}

function makeSettings(unitsOfMeasure: string = 'Imperial'): Settings {
  return { unitsOfMeasure } as Settings;
}

const MATERIALS: Array<AtmosphereSpecificHeat> = [
  { id: 1, substance: 'Nitrogen', specificHeat: 0.0185 },
  { id: 2, substance: 'Argon', specificHeat: 0.0125 },
];

function makeLoss(overrides: Partial<AtmosphereLoss> = {}): AtmosphereLoss {
  return {
    name: 'Loss #1',
    atmosphereGas: 1,
    specificHeat: 0.02,
    inletTemperature: 100,
    outletTemperature: 1400,
    flowRate: 1200,
    correctionFactor: 1,
    energySourceType: 'Fuel',
    fuelCost: 3.5,
    hoursPerYear: 8000,
    availableHeat: 70,
    ...overrides,
  };
}

function makeOutput(baselineLosses: Array<AtmosphereLossResults> = [], modificationLosses: Array<AtmosphereLossResults> = []): AtmosphereLossOutput {
  return {
    baseline: { totalFuelUse: 0, grossLoss: 0, totalFuelCost: 0, losses: baselineLosses },
    modification: { totalFuelUse: 0, grossLoss: 0, totalFuelCost: 0, losses: modificationLosses },
  };
}

type FormInputs = { index?: number, isBaseline?: boolean, selected?: boolean, settings?: Settings };

const UNIT_CASES: Array<{ field: string, imperial: string, metric: string }> = [
  { field: 'specificHeat', imperial: 'Btu/(scf-℉)', metric: 'kJ/(Nm 3-℃)' },
  { field: 'inletTemp', imperial: '℉', metric: '℃' },
  { field: 'outletTemp', imperial: '℉', metric: '℃' },
  { field: 'flowRate', imperial: 'scf/hr', metric: 'Nm 3' },
];

const ERROR_CASES: Array<{ field: string, value: number, message: string }> = [
  { field: 'hoursPerYear', value: null, message: 'Value required.' },
  { field: 'hoursPerYear', value: 9000, message: "Value can't be greater than 8760." },
  { field: 'hoursPerYear', value: -1, message: "Value can't be less than 0." },
  { field: 'availableHeat', value: null, message: 'Value Required' },
  { field: 'availableHeat', value: 0, message: 'Value must be greater than than 0.' },
  { field: 'availableHeat', value: 101, message: "Value can't be greater than 100%" },
  { field: 'specificHeat', value: null, message: 'Value Required' },
  { field: 'specificHeat', value: 0, message: 'Value must be greater than than 0.' },
  { field: 'inletTemp', value: null, message: 'Value Required' },
  { field: 'outletTemp', value: null, message: 'Value Required' },
  { field: 'flowRate', value: null, message: 'Value Required' },
  { field: 'flowRate', value: 0, message: 'Value must be greater than 0.' },
  { field: 'correctionFactor', value: null, message: 'Value Required' },
];

const ENERGY_SOURCE_CASES: Array<{ source: string, costLabel: string, heatLabel: string, calculateEnabled: boolean }> = [
  { source: 'Fuel', costLabel: 'Fuel Cost', heatLabel: 'Available Heat', calculateEnabled: true },
  { source: 'Steam', costLabel: 'Fuel Cost', heatLabel: 'Boiler Efficiency', calculateEnabled: true },
  { source: 'Electricity', costLabel: 'Energy Cost', heatLabel: 'System Efficiency', calculateEnabled: false },
];

describe('AtmosphereFormComponent', () => {
  let component: AtmosphereFormComponent;
  let fixture: ComponentFixture<AtmosphereFormComponent>;
  let serviceStub: Partial<AtmosphereService>;
  let dbSpy: jasmine.SpyObj<AtmosphereDbService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getControl(field: string): HTMLInputElement | null {
    return fixture.nativeElement.querySelector(`[formControlName="${field}"]`);
  }

  function getFormGroup(field: string): HTMLElement {
    return getControl(field).closest('.form-group') as HTMLElement;
  }

  function normalize(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function getErrorTexts(field: string): Array<string> {
    const alert = getFormGroup(field).querySelector('.alert-danger');
    if (!alert) {
      return [];
    }
    return Array.from(alert.querySelectorAll(':scope > span')).map(normalize);
  }

  function labelSpans(field: string): Array<string> {
    return Array.from(getFormGroup(field).querySelectorAll('label > span')).map(normalize);
  }

  function resultTexts(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.form-group.m-0 > div')).map(normalize);
  }

  async function createComponent(losses: Array<AtmosphereLoss> = [makeLoss()], inputs: FormInputs = {}): Promise<void> {
    const isBaseline = inputs.isBaseline ?? true;
    if (isBaseline) {
      serviceStub.baselineData.next(losses);
    } else {
      serviceStub.modificationData.next(losses);
    }
    fixture = TestBed.createComponent(AtmosphereFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', inputs.settings ?? makeSettings());
    fixture.componentRef.setInput('index', inputs.index ?? 0);
    fixture.componentRef.setInput('isBaseline', isBaseline);
    if (inputs.selected !== undefined) {
      fixture.componentRef.setInput('selected', inputs.selected);
    }
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function setDirtyValue(field: string, value: number | string): void {
    component.atmosphereLossForm.controls[field].setValue(value);
    component.atmosphereLossForm.controls[field].markAsDirty();
    component.calculate();
    fixture.detectChanges();
  }

  function materialModal(): BsModalStubDirective {
    return component.materialModal as unknown as BsModalStubDirective;
  }

  function flueGasModal(): BsModalStubDirective {
    return component.flueGasModal as unknown as BsModalStubDirective;
  }

  beforeEach(async () => {
    serviceStub = {
      baselineData: new BehaviorSubject<Array<AtmosphereLoss>>(undefined),
      modificationData: new BehaviorSubject<Array<AtmosphereLoss>>(undefined),
      output: new BehaviorSubject<AtmosphereLossOutput>(makeOutput()),
      resetData: new BehaviorSubject<boolean>(undefined),
      generateExample: new BehaviorSubject<boolean>(undefined),
      energySourceType: new BehaviorSubject<string>('Fuel'),
      modalOpen: new BehaviorSubject<boolean>(false),
      currentField: new BehaviorSubject<string>('default'),
      getAnnualEnergyUnit: jasmine.createSpy('getAnnualEnergyUnit').and.returnValue('MMBtu'),
      updateDataArray: jasmine.createSpy('updateDataArray'),
      removeLoss: jasmine.createSpy('removeLoss'),
    };
    dbSpy = jasmine.createSpyObj('AtmosphereDbService', ['getAllWithObservable', 'getByIdWithObservable']);
    dbSpy.getAllWithObservable.and.callFake(() => of(MATERIALS));
    dbSpy.getByIdWithObservable.and.callFake((id: number) => of({ ...MATERIALS.find(m => m.id == id) }));

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [AtmosphereFormComponent, SettingsLabelStubPipe, SigFigsStubPipe, BsModalStubDirective],
      providers: [
        AtmosphereFormService,
        UntypedFormBuilder,
        ConvertUnitsService,
        { provide: AtmosphereService, useValue: serviceStub },
        { provide: AtmosphereDbService, useValue: dbSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  describe('initialization', () => {
    it('builds the form from the baseline loss', async () => {
      await createComponent();
      expect(component.atmosphereLossForm.controls.flowRate.value).toBe(1200);
      expect(getControl('flowRate').value).toBe('1200');
    });

    it('builds the form from the modification loss', async () => {
      await createComponent([makeLoss({ flowRate: 600 })], { isBaseline: false });
      expect(getControl('flowRate').value).toBe('600');
    });

    it('builds a default form when the loss is missing', async () => {
      await createComponent([], { isBaseline: false });
      expect(component.atmosphereLossForm.controls.correctionFactor.value).toBe(1);
      expect(component.atmosphereLossForm.controls.flowRate.value).toBe('');
    });

    it('publishes the baseline energy source', async () => {
      serviceStub.energySourceType.next(undefined);
      await createComponent([makeLoss({ energySourceType: 'Steam' })]);
      expect(serviceStub.energySourceType.getValue()).toBe('Steam');
    });

    it('updates the service data on calculate', async () => {
      await createComponent();
      expect(serviceStub.updateDataArray).toHaveBeenCalledWith(jasmine.objectContaining({ flowRate: 1200 }), 0, true);
    });

    it('rebuilds the form when data is reset', async () => {
      await createComponent();
      serviceStub.baselineData.next([makeLoss({ flowRate: 333 })]);
      serviceStub.resetData.next(true);
      fixture.detectChanges();
      expect(getControl('flowRate').value).toBe('333');
    });

    it('rebuilds the form when an example is generated', async () => {
      await createComponent();
      serviceStub.baselineData.next([makeLoss({ flowRate: 444 })]);
      serviceStub.generateExample.next(true);
      fixture.detectChanges();
      expect(getControl('flowRate').value).toBe('444');
    });

    it('unsubscribes on destroy', async () => {
      await createComponent();
      const form = component.atmosphereLossForm;
      fixture.destroy();
      serviceStub.resetData.next(true);
      expect(component.atmosphereLossForm).toBe(form);
    });
  });

  describe('form state', () => {
    it('disables the form when deselected', async () => {
      await createComponent([makeLoss()], { selected: true });
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(component.atmosphereLossForm.disabled).toBeTrue();
    });

    it('re-enables the form when selected', async () => {
      await createComponent([makeLoss()], { selected: false });
      expect(component.atmosphereLossForm.disabled).toBeTrue();
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(component.atmosphereLossForm.enabled).toBeTrue();
    });
  });

  describe('dropdown options', () => {
    it('renders one gas option per material', async () => {
      await createComponent();
      expect(Array.from(getControl('atmosphereGas').querySelectorAll('option')).map(normalize)).toEqual(['Nitrogen', 'Argon']);
    });

    it('renders no gas options when there are no materials', async () => {
      dbSpy.getAllWithObservable.and.callFake(() => of([]));
      await createComponent();
      expect(getControl('atmosphereGas').querySelectorAll('option').length).toBe(0);
    });

    it('patches the specific heat when the gas changes', async () => {
      await createComponent();
      component.atmosphereLossForm.controls.atmosphereGas.setValue(2);
      await component.setProperties();
      expect(component.atmosphereLossForm.controls.specificHeat.value).toBe(0.0125);
    });
  });

  describe('template visibility: loss name', () => {
    it('shows the name with a remove link for baseline', async () => {
      await createComponent();
      expect(normalize(query('label.group-label'))).toContain('Loss #1');
      expect(query('.add-loss.text-danger')).not.toBeNull();
      expect(query('#equipmentName')).toBeNull();
    });

    it('hides the remove link for modification', async () => {
      await createComponent([makeLoss()], { isBaseline: false });
      expect(query('.add-loss.text-danger')).toBeNull();
    });

    it('removes the loss when the remove link is clicked', async () => {
      await createComponent([makeLoss(), makeLoss({ name: 'Loss #2' })], { index: 1 });
      query('.add-loss.text-danger').click();
      expect(serviceStub.removeLoss).toHaveBeenCalledWith(1);
    });

    it('switches to the name input while editing and back when done', async () => {
      await createComponent();
      query('.btn-edit-name').click();
      fixture.detectChanges();
      expect(query('#equipmentName')).not.toBeNull();
      expect(query('.fa-pencil')).toBeNull();

      query('.fa-save').click();
      fixture.detectChanges();
      expect(query('#equipmentName')).toBeNull();
      expect(query('.fa-pencil')).not.toBeNull();
    });

    it('shows the name error only when editing an empty dirty name', async () => {
      await createComponent();
      component.editLossName();
      fixture.detectChanges();
      expect(query('label.group-label .alert-danger')).toBeNull();
      setDirtyValue('name', '');
      expect(normalize(query('label.group-label .alert-danger'))).toBe('Please enter a loss name.');
    });
  });

  describe('template visibility: first loss section', () => {
    it('shows energy source, hours, cost, and available heat for the first loss', async () => {
      await createComponent();
      expect(query('.toggle-btn')).not.toBeNull();
      expect(getControl('hoursPerYear')).not.toBeNull();
      expect(getControl('fuelCost')).not.toBeNull();
      expect(getControl('availableHeat')).not.toBeNull();
    });

    it('hides the first loss section for later losses', async () => {
      await createComponent([makeLoss(), makeLoss({ name: 'Loss #2' })], { index: 1 });
      expect(query('.toggle-btn')).toBeNull();
      expect(getControl('hoursPerYear')).toBeNull();
      expect(getControl('fuelCost')).toBeNull();
      expect(getControl('availableHeat')).toBeNull();
      expect(getControl('flowRate')).not.toBeNull();
    });

    ENERGY_SOURCE_CASES.forEach(({ source, costLabel, heatLabel, calculateEnabled }) => {
      it(`shows the ${source} labels`, async () => {
        serviceStub.energySourceType.next(source);
        await createComponent([makeLoss({ energySourceType: source })]);
        expect(labelSpans('fuelCost')).toEqual([costLabel]);
        expect(labelSpans('availableHeat')).toEqual([heatLabel]);
        const links = Array.from(getFormGroup('availableHeat').querySelectorAll('label > a'));
        expect(links.length).toBe(1);
        expect(links[0].classList.contains('disabled')).toBe(!calculateEnabled);
        expect(links[0].classList.contains('click-link')).toBe(calculateEnabled);
      });
    });

    it('changes the energy source from the toggle buttons', async () => {
      await createComponent();
      const buttons: Array<HTMLButtonElement> = Array.from(fixture.nativeElement.querySelectorAll('.toggle-btn'));
      buttons[2].click();
      fixture.detectChanges();
      expect(component.atmosphereLossForm.controls.energySourceType.value).toBe('Steam');
      expect(serviceStub.energySourceType.getValue()).toBe('Steam');
      expect(labelSpans('availableHeat')).toEqual(['Boiler Efficiency']);
    });

    it('follows the baseline energy source for modifications', async () => {
      await createComponent([makeLoss()], { isBaseline: false });
      serviceStub.energySourceType.next('Electricity');
      fixture.detectChanges();
      expect(labelSpans('fuelCost')).toEqual(['Energy Cost']);
    });
  });

  describe('units', () => {
    UNIT_CASES.forEach(({ field, imperial, metric }) => {
      it(`shows the imperial unit for ${field}`, async () => {
        await createComponent();
        expect(Array.from(getFormGroup(field).querySelectorAll('.input-group-addon.units')).map(normalize)).toEqual([imperial]);
      });

      it(`shows the metric unit for ${field}`, async () => {
        await createComponent([makeLoss()], { settings: makeSettings('Metric') });
        expect(Array.from(getFormGroup(field).querySelectorAll('.input-group-addon.units')).map(normalize)).toEqual([metric]);
      });

      it(`shows no unit for ${field} with another unit system`, async () => {
        await createComponent([makeLoss()], { settings: makeSettings('Other') });
        expect(getFormGroup(field).querySelectorAll('.input-group-addon.units').length).toBe(0);
      });
    });

    it('shows the fuel cost unit from the energy unit', async () => {
      await createComponent();
      expect(normalize(getFormGroup('fuelCost').querySelector('.input-group-addon.units'))).toBe('$/MMBtu');
    });
  });

  describe('validation errors', () => {
    ERROR_CASES.forEach(({ field, value, message }) => {
      it(`shows only "${message}" for ${field} = ${value}`, async () => {
        await createComponent();
        setDirtyValue(field, value);
        expect(getErrorTexts(field)).toEqual([message]);
      });
    });

    it('hides errors for an invalid but pristine field', async () => {
      await createComponent([makeLoss({ flowRate: null })]);
      expect(component.atmosphereLossForm.controls.flowRate.invalid).toBeTrue();
      expect(getErrorTexts('flowRate')).toEqual([]);
    });

    it('hides errors for a valid dirty field', async () => {
      await createComponent();
      setDirtyValue('flowRate', 50);
      expect(getErrorTexts('flowRate')).toEqual([]);
    });

    it('shows no fuel cost error because fuel cost has no validators', async () => {
      await createComponent();
      setDirtyValue('fuelCost', null);
      expect(getErrorTexts('fuelCost')).toEqual([]);
    });
  });

  describe('warnings', () => {
    it('shows the temperature warning on inlet and outlet when inlet exceeds outlet', async () => {
      await createComponent([makeLoss({ inletTemperature: 1500, outletTemperature: 100 })]);
      expect(normalize(getFormGroup('inletTemp').querySelector('.alert-warning'))).toBe('Inlet temperature is greater than outlet temperature');
      expect(normalize(getFormGroup('outletTemp').querySelector('.alert-warning'))).toBe('Inlet temperature is greater than outlet temperature');
    });

    it('hides the temperature warning for valid temperatures', async () => {
      await createComponent();
      expect(query('.alert-warning')).toBeNull();
    });

    it('updates the warning as temperatures change', async () => {
      await createComponent();
      setDirtyValue('inletTemp', 2000);
      expect(fixture.nativeElement.querySelectorAll('.alert-warning').length).toBe(2);
    });
  });

  describe('loss results', () => {
    it('hides results when there is no loss result', async () => {
      await createComponent();
      expect(resultTexts()).toEqual([]);
    });

    it('shows the baseline loss result values', async () => {
      serviceStub.output.next(makeOutput([{ atmosphereLoss: 12.5, grossLoss: 25, energyUnit: 'MMBtu' }]));
      await createComponent();
      expect(resultTexts()).toEqual(['12.5 MMBtu/hr', '25 MMBtu/hr']);
    });

    it('shows placeholders for zero loss result values', async () => {
      serviceStub.output.next(makeOutput([{ atmosphereLoss: 0, grossLoss: 0, energyUnit: 'MMBtu' }]));
      await createComponent();
      expect(resultTexts()).toEqual(['— —', '— —']);
    });

    it('shows the modification loss result for its index', async () => {
      serviceStub.output.next(makeOutput([{ atmosphereLoss: 1, grossLoss: 2, energyUnit: 'MMBtu' }], [{ atmosphereLoss: 3, grossLoss: 4, energyUnit: 'kWh' }]));
      await createComponent([makeLoss()], { isBaseline: false });
      expect(resultTexts()).toEqual(['3 kWh/hr', '4 kWh/hr']);
    });

    it('updates results when the output changes', async () => {
      await createComponent();
      serviceStub.output.next(makeOutput([{ atmosphereLoss: 7, grossLoss: 0, energyUnit: 'MMBtu' }]));
      fixture.detectChanges();
      expect(resultTexts()).toEqual(['7 MMBtu/hr', '— —']);
    });
  });

  describe('modals', () => {
    it('renders no modal content by default', async () => {
      await createComponent();
      expect(query('app-atmosphere-specific-heat-material')).toBeNull();
      expect(query('app-flue-gas-modal')).toBeNull();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('opens and closes the specific heat modal', async () => {
      await createComponent();
      (getFormGroup('atmosphereGas').querySelector('#materialHelp') as HTMLElement).click();
      fixture.detectChanges();
      expect(materialModal().show).toHaveBeenCalled();
      expect(serviceStub.modalOpen.getValue()).toBeTrue();
      expect(query('app-atmosphere-specific-heat-material')).not.toBeNull();

      await component.hideSpecificHeatModal({ substance: 'Argon' });
      fixture.detectChanges();
      expect(component.atmosphereLossForm.controls.atmosphereGas.value).toBe(2);
      expect(materialModal().hide).toHaveBeenCalled();
      expect(serviceStub.modalOpen.getValue()).toBeFalse();
      expect(query('app-atmosphere-specific-heat-material')).toBeNull();
    });

    it('opens and closes the flue gas modal', async () => {
      await createComponent();
      (getFormGroup('availableHeat').querySelector('#materialHelp') as HTMLElement).click();
      fixture.detectChanges();
      expect(flueGasModal().show).toHaveBeenCalled();
      expect(query('app-flue-gas-modal')).not.toBeNull();

      component.hideFlueGasModal({ calculatedAvailableHeat: 65.43 } as any);
      fixture.detectChanges();
      expect(component.atmosphereLossForm.controls.availableHeat.value).toBe(65.4);
      expect(flueGasModal().hide).toHaveBeenCalled();
      expect(query('app-flue-gas-modal')).toBeNull();
    });

    it('opens, saves, and closes the operating hours modal', async () => {
      await createComponent();
      query('.op-hour-addon a').click();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();

      component.updateOperatingHours({ hoursPerYear: 4000 } as OperatingHours);
      fixture.detectChanges();
      expect(component.atmosphereLossForm.controls.hoursPerYear.value).toBe(4000);
      expect(query('app-operating-hours-modal')).toBeNull();
    });
  });

  describe('user actions', () => {
    it('publishes the focused field', async () => {
      await createComponent();
      getControl('flowRate').dispatchEvent(new Event('focus'));
      expect(serviceStub.currentField.getValue()).toBe('flowRate');
    });

    it('recalculates on input', async () => {
      await createComponent();
      component.atmosphereLossForm.controls.flowRate.setValue(900);
      getControl('flowRate').dispatchEvent(new Event('input'));
      expect(serviceStub.updateDataArray).toHaveBeenCalledWith(jasmine.objectContaining({ flowRate: 900 }), 0, true);
    });
  });
});
