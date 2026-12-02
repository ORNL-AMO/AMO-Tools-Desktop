import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { AirHeatingFormComponent } from './air-heating-form.component';
import { AirHeatingService } from '../air-heating.service';
import { AirHeatingFormService } from '../air-heating-form.service';
import { PhastService } from '../../../../phast/phast.service';
import { FlueGasMaterialDbService } from '../../../../indexedDb/flue-gas-material-db.service';
import { SolidLiquidMaterialDbService } from '../../../../indexedDb/solid-liquid-material-db.service';
import { AirHeatingInput } from '../../../../shared/models/phast/airHeating';
import { FlueGasMaterial, SolidLiquidFlueGasMaterial } from '../../../../shared/models/materials';
import { OperatingHours } from '../../../../shared/models/operations';
import { Settings } from '../../../../shared/models/settings';

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

// Stands in for ngx-bootstrap's ModalDirective so `#gasMaterialModal="bs-modal"` resolves.
@Directive({
  selector: '[bsModal]',
  exportAs: 'bs-modal',
  standalone: false,
})
class BsModalStubDirective {
  isShown = false;
  show = jasmine.createSpy('show').and.callFake(() => this.isShown = true);
  hide = jasmine.createSpy('hide').and.callFake(() => this.isShown = false);
}

function makeSettings(unitsOfMeasure: string = 'Imperial'): Settings {
  return {
    unitsOfMeasure,
    steamTemperatureMeasurement: unitsOfMeasure == 'Metric' ? 'C' : 'F',
  } as Settings;
}

function makeGasMaterial(id: number, substance: string): FlueGasMaterial {
  return {
    id, substance,
    C2H6: 3.1, C3H8: 0.4, C4H10_CnH2n: 0.1, CH4: 94.1, CO: 0.1, CO2: 0.5, H2: 0.1, H2O: 0, N2: 1.4, O2: 0.2, SO2: 0,
    heatingValue: 22030, heatingValueVolume: 1032, specificGravity: 0.57,
  };
}

function makeSolidMaterial(id: number, substance: string): SolidLiquidFlueGasMaterial {
  return { id, substance, carbon: 70, hydrogen: 5, inertAsh: 10, moisture: 5, nitrogen: 1, o2: 8, sulphur: 1, heatingValue: 12000 };
}

const GAS_MATERIALS: Array<FlueGasMaterial> = [makeGasMaterial(1, 'Natural Gas'), makeGasMaterial(2, 'Coke Oven Gas')];
const SOLID_MATERIALS: Array<SolidLiquidFlueGasMaterial> = [makeSolidMaterial(1, 'Coal'), makeSolidMaterial(2, 'Fuel Oil')];

function makeInput(overrides: Partial<AirHeatingInput> = {}): AirHeatingInput {
  return {
    operatingHours: 8000,
    gasFuelType: true,
    utilityType: 'Natural Gas',
    fuelCost: 5,
    materialTypeId: 1,
    flueTemperature: 500,
    flueGasO2: 3,
    oxygenCalculationMethod: 'Excess Air',
    excessAir: 15,
    fireRate: 10,
    airflow: 1000,
    inletTemperature: 60,
    heaterEfficiency: 80,
    hxEfficiency: 60,
    substance: 'Natural Gas',
    CH4: 94.1, C2H6: 3.1, N2: 1.4, H2: 0.1, C3H8: 0.4, C4H10_CnH2n: 0.1, H2O: 0, CO: 0.1, CO2: 0.5, SO2: 0, O2: 0.2,
    ...overrides,
  };
}

const O2_METHOD: Partial<AirHeatingInput> = { oxygenCalculationMethod: 'Oxygen in Flue Gas' };
const SOLID_FUEL: Partial<AirHeatingInput> = { gasFuelType: false, CH4: undefined };

const UNIT_CASES: Array<{ field: string, imperial: string, metric: string, other: string }> = [
  { field: 'fuelCost', imperial: '$/ MMBtu', metric: '$/ GJ', other: '$/' },
  { field: 'fireRate', imperial: 'MMBtu/hr', metric: 'GJ/hr', other: '' },
  { field: 'airflow', imperial: 'scfm', metric: 'Nm3/min', other: '' },
];

const ERROR_CASES: Array<{ field: string, value: number, message: string, input?: Partial<AirHeatingInput> }> = [
  { field: 'operatingHours', value: null, message: 'Value required.' },
  { field: 'flueTemperature', value: null, message: 'Value Required' },
  { field: 'excessAir', value: null, message: 'Value Required' },
  { field: 'flueGasO2', value: null, message: 'Value Required', input: O2_METHOD },
  { field: 'moistureInAirCombustion', value: null, message: 'Value Required', input: SOLID_FUEL },
  { field: 'moistureInAirCombustion', value: -1, message: "Value can't be less than 0 %.", input: SOLID_FUEL },
  { field: 'fireRate', value: null, message: 'Value Required' },
  { field: 'fireRate', value: -1, message: "Value can't be less than 0." },
  { field: 'airflow', value: null, message: 'Value Required' },
  { field: 'airflow', value: -1, message: "Value can't be less than 0." },
  { field: 'inletTemperature', value: null, message: 'Value Required' },
  { field: 'heaterEfficiency', value: null, message: 'Value Required' },
  { field: 'heaterEfficiency', value: -1, message: "Value can't be less than 0." },
  { field: 'heaterEfficiency', value: 101, message: "Value can't be greater than 100." },
  { field: 'hxEfficiency', value: null, message: 'Value Required' },
  { field: 'hxEfficiency', value: -1, message: "Value can't be less than 0." },
  { field: 'hxEfficiency', value: 101, message: "Value can't be greater than 100." },
];

describe('AirHeatingFormComponent', () => {
  let component: AirHeatingFormComponent;
  let fixture: ComponentFixture<AirHeatingFormComponent>;
  let serviceStub: Partial<AirHeatingService>;
  let phastSpy: jasmine.SpyObj<PhastService>;
  let gasDbSpy: jasmine.SpyObj<FlueGasMaterialDbService>;
  let solidDbSpy: jasmine.SpyObj<SolidLiquidMaterialDbService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getInput(field: string): HTMLInputElement | null {
    return fixture.nativeElement.querySelector(`#${field}`);
  }

  function getFormGroup(field: string): HTMLElement {
    return getInput(field).closest('.form-group') as HTMLElement;
  }

  function normalize(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function getUnitText(field: string): string {
    return normalize(getFormGroup(field).querySelector('.input-group-addon.units:not(.op-hour-addon)'));
  }

  function getErrorTexts(field: string): Array<string> {
    const alert = getFormGroup(field).querySelector('.alert-danger');
    if (!alert) {
      return [];
    }
    return Array.from(alert.querySelectorAll(':scope > span')).map(normalize);
  }

  function optionTexts(field: string): Array<string> {
    return Array.from(getInput(field).querySelectorAll('option')).map(normalize);
  }

  function createComponent(input: AirHeatingInput = makeInput(), inputs: { settings?: Settings, inTreasureHunt?: boolean, inModal?: boolean } = {}): void {
    serviceStub.airHeatingInput.next(input);
    fixture = TestBed.createComponent(AirHeatingFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', inputs.settings ?? makeSettings());
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    if (inputs.inModal !== undefined) {
      fixture.componentRef.setInput('inModal', inputs.inModal);
    }
    fixture.detectChanges();
  }

  function setDirtyValue(field: string, value: number): void {
    component.form.controls[field].setValue(value);
    component.form.controls[field].markAsDirty();
    component.calculate();
    fixture.detectChanges();
  }

  function modal(name: 'gasMaterialModal' | 'solidMaterialModal'): BsModalStubDirective {
    return component[name] as unknown as BsModalStubDirective;
  }

  beforeEach(async () => {
    serviceStub = {
      airHeatingInput: new BehaviorSubject<AirHeatingInput>(undefined),
      resetData: new BehaviorSubject<boolean>(undefined),
      generateExample: new BehaviorSubject<boolean>(undefined),
      modalOpen: new BehaviorSubject<boolean>(false),
      currentField: new BehaviorSubject<string>(undefined),
      getTreasureHuntFuelCost: jasmine.createSpy('getTreasureHuntFuelCost').and.returnValue(11),
    };
    phastSpy = jasmine.createSpyObj('PhastService', ['flueGasCalculateExcessAir', 'flueGasCalculateO2', 'flueGasByMassCalculateExcessAir', 'flueGasByMassCalculateO2']);
    phastSpy.flueGasCalculateExcessAir.and.returnValue(30.5);
    phastSpy.flueGasCalculateO2.and.returnValue(4.2);
    phastSpy.flueGasByMassCalculateExcessAir.and.returnValue(20.25);
    phastSpy.flueGasByMassCalculateO2.and.returnValue(5.5);
    gasDbSpy = jasmine.createSpyObj('FlueGasMaterialDbService', ['getAllMaterials']);
    gasDbSpy.getAllMaterials.and.returnValue(GAS_MATERIALS);
    solidDbSpy = jasmine.createSpyObj('SolidLiquidMaterialDbService', ['getAllMaterials', 'getById']);
    solidDbSpy.getAllMaterials.and.returnValue(SOLID_MATERIALS);
    solidDbSpy.getById.and.callFake((id: number) => SOLID_MATERIALS.find(m => m.id == id));

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [AirHeatingFormComponent, SettingsLabelStubPipe, BsModalStubDirective],
      providers: [
        AirHeatingFormService,
        UntypedFormBuilder,
        { provide: AirHeatingService, useValue: serviceStub },
        { provide: PhastService, useValue: phastSpy },
        { provide: FlueGasMaterialDbService, useValue: gasDbSpy },
        { provide: SolidLiquidMaterialDbService, useValue: solidDbSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  describe('initialization', () => {
    it('builds the form from the service input', () => {
      createComponent();
      expect(component.form.controls.operatingHours.value).toBe(8000);
      expect(getInput('operatingHours').value).toBe('8000');
    });

    it('publishes the calculated input to the service', () => {
      createComponent();
      expect(serviceStub.airHeatingInput.getValue()).toEqual(jasmine.objectContaining({ operatingHours: 8000, flueGasO2: 4.2 }));
    });

    it('patches solid material properties when no composition is set', () => {
      createComponent(makeInput(SOLID_FUEL));
      expect(solidDbSpy.getById).toHaveBeenCalledWith(1);
      expect(component.form.controls.carbon.value).toBe(70);
      expect(component.form.controls.substance.value).toBe('Coal');
    });

    it('rebuilds the form when data is reset', () => {
      createComponent();
      serviceStub.airHeatingInput.next(makeInput({ operatingHours: 250 }));
      serviceStub.resetData.next(true);
      fixture.detectChanges();
      expect(getInput('operatingHours').value).toBe('250');
    });

    it('rebuilds the form when an example is generated', () => {
      createComponent();
      serviceStub.airHeatingInput.next(makeInput({ airflow: 777 }));
      serviceStub.generateExample.next(true);
      fixture.detectChanges();
      expect(getInput('airflow').value).toBe('777');
    });

    it('unsubscribes on destroy', () => {
      createComponent();
      const form = component.form;
      fixture.destroy();
      serviceStub.resetData.next(true);
      expect(component.form).toBe(form);
    });
  });

  describe('dropdown options', () => {
    it('renders gas fuel options for gas fuels', () => {
      createComponent();
      expect(optionTexts('materialTypeId')).toEqual(['Natural Gas', 'Coke Oven Gas']);
    });

    it('renders solid/liquid fuel options for solid fuels', () => {
      createComponent(makeInput(SOLID_FUEL));
      expect(optionTexts('materialTypeId')).toEqual(['Coal', 'Fuel Oil']);
    });

    it('renders no fuel options when there are no materials', () => {
      gasDbSpy.getAllMaterials.and.returnValue([]);
      createComponent();
      expect(optionTexts('materialTypeId')).toEqual([]);
    });

    it('renders the calculation method options', () => {
      createComponent();
      expect(optionTexts('oxygenCalculationMethod')).toEqual(['Excess Air', 'Oxygen in Flue Gas']);
    });

    it('switches fuel options when the fuel type changes', () => {
      createComponent();
      component.form.controls.gasFuelType.setValue(false);
      component.changeFuelType();
      fixture.detectChanges();
      expect(optionTexts('materialTypeId')).toEqual(['Coal', 'Fuel Oil']);
      expect(serviceStub.airHeatingInput.getValue().gasFuelType).toBeFalse();
    });
  });

  describe('template visibility: utility type', () => {
    it('is hidden outside treasure hunt', () => {
      createComponent();
      expect(getInput('utilityType')).toBeNull();
    });

    it('is shown in treasure hunt for gas fuel', () => {
      createComponent(makeInput(), { inTreasureHunt: true });
      expect(optionTexts('utilityType')).toEqual(['Natural Gas', 'Other Gas']);
    });

    it('is hidden in treasure hunt for solid fuel', () => {
      createComponent(makeInput(SOLID_FUEL), { inTreasureHunt: true });
      expect(getInput('utilityType')).toBeNull();
    });

    it('sets the treasure hunt fuel cost when the utility type changes', () => {
      const settings = makeSettings();
      createComponent(makeInput(), { inTreasureHunt: true, settings });
      component.form.controls.utilityType.setValue('Other Fuel');
      getInput('utilityType').dispatchEvent(new Event('change'));
      expect(serviceStub.getTreasureHuntFuelCost).toHaveBeenCalledWith('Other Fuel', settings);
      expect(component.form.controls.fuelCost.value).toBe(11);
    });
  });

  describe('template visibility: add new fuel', () => {
    it('shows the add fuel link outside a modal', () => {
      createComponent();
      expect(query('#materialHelp')).not.toBeNull();
    });

    it('hides the add fuel link in a modal', () => {
      createComponent(makeInput(), { inModal: true });
      expect(query('#materialHelp')).toBeNull();
    });
  });

  describe('units', () => {
    UNIT_CASES.forEach(({ field, imperial, metric, other }) => {
      it(`shows the imperial unit for ${field}`, () => {
        createComponent();
        expect(getUnitText(field)).toBe(imperial);
      });

      it(`shows the metric unit for ${field}`, () => {
        createComponent(makeInput(), { settings: makeSettings('Metric') });
        expect(getUnitText(field)).toBe(metric);
      });

      it(`shows no unit for ${field} with another unit system`, () => {
        createComponent(makeInput(), { settings: { ...makeSettings(), unitsOfMeasure: 'Other' } as Settings });
        expect(getUnitText(field)).toBe(other);
      });
    });
  });

  describe('oxygen calculation method', () => {
    it('shows the excess air input and calculated O2 for the excess air method', () => {
      createComponent();
      expect(getInput('excessAir')).not.toBeNull();
      expect(getInput('flueGasO2')).toBeNull();
      expect(normalize(getFormGroup('excessAir').querySelector('.text-center'))).toBe('04.20 %');
    });

    it('shows the O2 input and calculated excess air for the oxygen method', () => {
      createComponent(makeInput(O2_METHOD));
      expect(getInput('flueGasO2')).not.toBeNull();
      expect(getInput('excessAir')).toBeNull();
      const calculated = Array.from(fixture.nativeElement.querySelectorAll('.form-group'))
        .find((g: HTMLElement) => g.querySelector('label')?.textContent.trim() === 'Excess Air') as HTMLElement;
      expect(normalize(calculated.querySelector('.text-center'))).toBe('30.50 %');
    });

    it('switches inputs when the method changes', () => {
      createComponent();
      component.form.controls.oxygenCalculationMethod.setValue('Oxygen in Flue Gas');
      getInput('oxygenCalculationMethod').dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(getInput('flueGasO2')).not.toBeNull();
      expect(getInput('excessAir')).toBeNull();
    });

    it('uses the mass calculations for solid fuels', () => {
      createComponent(makeInput({ ...SOLID_FUEL, ...O2_METHOD }));
      expect(phastSpy.flueGasByMassCalculateExcessAir).toHaveBeenCalled();
      expect(component.form.controls.excessAir.value).toBe(20.25);
    });

    it('zeroes O2 when excess air is invalid', () => {
      createComponent(makeInput({ excessAir: null }));
      expect(component.calculationFlueGasO2).toBe(0);
      expect(component.form.controls.flueGasO2.value).toBe(0);
    });

    it('zeroes excess air when O2 is invalid', () => {
      createComponent(makeInput({ ...O2_METHOD, flueGasO2: null }));
      expect(component.calculationExcessAir).toBe(0);
      expect(component.form.controls.excessAir.value).toBe(0);
    });
  });

  describe('warnings', () => {
    it('shows the O2 warning for an out of range O2 value', () => {
      createComponent(makeInput(O2_METHOD));
      setDirtyValue('flueGasO2', 25);
      expect(normalize(getFormGroup('flueGasO2').querySelector('.alert-warning'))).toBe('Oxygen levels in Flue Gas must be greater than or equal to 0 and less than 21 percent');
    });

    it('hides the O2 warning for a typical O2 value', () => {
      createComponent(makeInput(O2_METHOD));
      expect(getFormGroup('flueGasO2').querySelector('.alert-warning')).toBeNull();
    });

    it('hides the O2 warning with the excess air method even when the O2 value is out of range', () => {
      phastSpy.flueGasCalculateO2.and.returnValue(25);
      createComponent();
      expect(component.o2Warning).not.toBeNull();
      expect(query('.alert-warning')).toBeNull();
    });
  });

  describe('template visibility: moisture in combustion air', () => {
    it('is hidden for gas fuel', () => {
      createComponent();
      expect(getInput('moistureInAirCombustion')).toBeNull();
    });

    it('is shown for solid fuel', () => {
      createComponent(makeInput(SOLID_FUEL));
      expect(getInput('moistureInAirCombustion')).not.toBeNull();
    });
  });

  describe('validation errors', () => {
    ERROR_CASES.forEach(({ field, value, message, input }) => {
      it(`shows only "${message}" for ${field} = ${value}`, () => {
        createComponent(makeInput(input));
        setDirtyValue(field, value);
        expect(getErrorTexts(field)).toEqual([message]);
      });
    });

    it('hides errors for an invalid but pristine field', () => {
      createComponent(makeInput({ fireRate: null }));
      expect(component.form.controls.fireRate.invalid).toBeTrue();
      expect(getErrorTexts('fireRate')).toEqual([]);
    });

    it('hides errors for a valid dirty field', () => {
      createComponent();
      setDirtyValue('fireRate', 3);
      expect(getErrorTexts('fireRate')).toEqual([]);
    });

    it('shows no fuel cost error because fuel cost has no validators', () => {
      createComponent();
      setDirtyValue('fuelCost', null);
      expect(getErrorTexts('fuelCost')).toEqual([]);
    });
  });

  describe('material modals', () => {
    it('renders no material components by default', () => {
      createComponent();
      expect(query('app-flue-gas-material')).toBeNull();
      expect(query('app-solid-liquid-flue-gas-material')).toBeNull();
    });

    it('opens the gas material modal for gas fuel', () => {
      createComponent();
      query('#materialHelp').click();
      fixture.detectChanges();
      expect(modal('gasMaterialModal').show).toHaveBeenCalled();
      expect(serviceStub.modalOpen.getValue()).toBeTrue();
      expect(query('app-flue-gas-material')).not.toBeNull();
      expect(query('app-solid-liquid-flue-gas-material')).toBeNull();
    });

    it('opens the solid material modal for solid fuel', () => {
      createComponent(makeInput(SOLID_FUEL));
      query('#materialHelp').click();
      fixture.detectChanges();
      expect(modal('solidMaterialModal').show).toHaveBeenCalled();
      expect(query('app-solid-liquid-flue-gas-material')).not.toBeNull();
      expect(query('app-flue-gas-material')).toBeNull();
    });

    it('selects the new material and closes the modal', () => {
      createComponent();
      component.showMaterialModal();
      fixture.detectChanges();
      component.hideMaterialModal({ substance: 'Coke Oven Gas' });
      fixture.detectChanges();
      expect(component.form.controls.materialTypeId.value).toBe(2);
      expect(modal('gasMaterialModal').hide).toHaveBeenCalled();
      expect(serviceStub.modalOpen.getValue()).toBeFalse();
      expect(query('app-flue-gas-material')).toBeNull();
    });
  });

  describe('operating hours modal', () => {
    it('is hidden by default', () => {
      createComponent();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('opens from the calculator icon and closes', () => {
      createComponent();
      query('.op-hour-addon a').click();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('saves operating hours and closes', () => {
      createComponent();
      component.openOperatingHoursModal();
      fixture.detectChanges();
      component.updateOperatingHours({ hoursPerYear: 4000 } as OperatingHours);
      fixture.detectChanges();
      expect(component.form.controls.operatingHours.value).toBe(4000);
      expect(serviceStub.airHeatingInput.getValue().operatingHours).toBe(4000);
      expect(query('app-operating-hours-modal')).toBeNull();
    });
  });

  describe('user actions', () => {
    it('publishes the focused field', () => {
      createComponent();
      getInput('airflow').dispatchEvent(new Event('focus'));
      expect(serviceStub.currentField.getValue()).toBe('airflow');
    });

    it('publishes the modal fuel field when in a modal', () => {
      createComponent(makeInput(), { inModal: true });
      getInput('materialTypeId').dispatchEvent(new Event('focus'));
      expect(serviceStub.currentField.getValue()).toBe('materialTypeIdModal');
    });

    it('recalculates on input', () => {
      createComponent();
      component.form.controls.airflow.setValue(1234);
      getInput('airflow').dispatchEvent(new Event('input'));
      expect(serviceStub.airHeatingInput.getValue().airflow).toBe(1234);
    });
  });
});
