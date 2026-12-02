import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { FlueGasFormMassComponent } from './flue-gas-form-mass.component';
import { FlueGasService } from '../flue-gas.service';
import { FlueGasFormService } from '../flue-gas-form.service';
import { PhastService } from '../../../../phast/phast.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { SolidLiquidMaterialDbService } from '../../../../indexedDb/solid-liquid-material-db.service';
import { SolidLiquidFlueGasMaterial } from '../../../../shared/models/materials';
import { FlueGas, FlueGasWarnings } from '../../../../shared/models/phast/losses/flueGas';
import { Settings } from '../../../../shared/models/settings';

@Pipe({ name: 'settingsLabel', standalone: false })
class SettingsLabelStubPipe implements PipeTransform {
  transform(value: string): string {
    return value;
  }
}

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

function makeMaterial(id: number, substance: string): SolidLiquidFlueGasMaterial {
  return { id, substance, carbon: 75, hydrogen: 5, inertAsh: 9, moisture: 6, nitrogen: 1.5, o2: 3, sulphur: 0.5, heatingValue: 0 };
}

const MATERIALS: Array<SolidLiquidFlueGasMaterial> = [
  makeMaterial(1, 'Bituminous Coal'),
  makeMaterial(2, 'Fuel Oil #2'),
];

function makeSettings(unitsOfMeasure: string = 'Imperial'): Settings {
  return { unitsOfMeasure, steamTemperatureMeasurement: 'F', energyResultUnit: 'MMBtu' } as Settings;
}

function makeWarnings(overrides: Partial<FlueGasWarnings> = {}): FlueGasWarnings {
  return { flueGasTemp: null, o2Warning: null, ...overrides };
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

interface MassFormInputs {
  settings?: Settings;
  isBaseline?: boolean;
  inModal?: boolean;
  selected?: boolean;
}

// fields whose only validator message is "Value Required"
const REQUIRED_FIELDS: Array<string> = [
  'flueGasTemperature', 'ambientAirTemp', 'combustionAirTemperature', 'fuelTemperature',
  'moistureInAirCombustion', 'ashDischargeTemperature', 'unburnedCarbonInAsh', 'heatInput',
];

// percentage fields with min 0 / max 100 validators
const PERCENT_FIELDS: Array<string> = ['moistureInAirCombustion', 'unburnedCarbonInAsh'];

describe('FlueGasFormMassComponent', () => {
  let component: FlueGasFormMassComponent;
  let fixture: ComponentFixture<FlueGasFormMassComponent>;
  let flueGasServiceMock: Partial<FlueGasService>;
  let phastServiceSpy: jasmine.SpyObj<PhastService>;
  let materials: BehaviorSubject<Array<SolidLiquidFlueGasMaterial>>;
  let warningsSpy: jasmine.Spy;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getFormGroup(field: string): HTMLElement {
    return query(`#${field}`).closest('.form-group') as HTMLElement;
  }

  function getErrorMessages(field: string): Array<string> {
    const block = getFormGroup(field).querySelector('.alert-danger');
    return block ? Array.from(block.children).map((span: Element) => collapseWhitespace(span.textContent)) : [];
  }

  function getUnitText(field: string): Array<string> {
    return Array.from(getFormGroup(field).querySelectorAll('.input-group-addon.units'))
      .map((unit: HTMLElement) => collapseWhitespace(unit.textContent));
  }

  function setDirtyValue(field: string, value: number): void {
    component.byMassForm.controls[field].setValue(value);
    component.byMassForm.controls[field].markAsDirty();
    fixture.detectChanges();
  }

  function setWarnings(warnings: FlueGasWarnings): void {
    warningsSpy.and.returnValue(warnings);
    component.calculate();
    fixture.detectChanges();
  }

  function useOxygenMethod(): void {
    component.byMassForm.controls.oxygenCalculationMethod.setValue('Oxygen In Flue Gas');
    component.changeMethod();
    fixture.detectChanges();
  }

  function createComponent(inputs: MassFormInputs = {}): void {
    fixture = TestBed.createComponent(FlueGasFormMassComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', inputs.settings ?? makeSettings());
    fixture.componentRef.setInput('isBaseline', inputs.isBaseline ?? true);
    fixture.componentRef.setInput('inModal', inputs.inModal ?? false);
    fixture.componentRef.setInput('selected', inputs.selected ?? true);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    materials = new BehaviorSubject<Array<SolidLiquidFlueGasMaterial>>(MATERIALS);
    flueGasServiceMock = {
      baselineData: new BehaviorSubject<FlueGas>(undefined),
      modificationData: new BehaviorSubject<FlueGas>(undefined),
      resetData: new BehaviorSubject<boolean>(undefined),
      currentField: new BehaviorSubject<string>('default'),
      modalOpen: new BehaviorSubject<boolean>(false),
    };
    phastServiceSpy = jasmine.createSpyObj('PhastService', [
      'flueGasByMassCalculateExcessAir', 'flueGasByMassCalculateO2', 'flueGasByMassCalculateHeatingValue',
    ]);
    phastServiceSpy.flueGasByMassCalculateExcessAir.and.returnValue(15);
    phastServiceSpy.flueGasByMassCalculateO2.and.returnValue(3);
    phastServiceSpy.flueGasByMassCalculateHeatingValue.and.returnValue(13000);
    const convertUnitsServiceSpy = jasmine.createSpyObj('ConvertUnitsService', ['value']);
    convertUnitsServiceSpy.value.and.returnValue({ from: () => ({ to: () => 30238.5 }) });

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [FlueGasFormMassComponent, SettingsLabelStubPipe, BsModalStubDirective],
      providers: [
        FlueGasFormService,
        UntypedFormBuilder,
        { provide: ConvertUnitsService, useValue: convertUnitsServiceSpy },
        { provide: PhastService, useValue: phastServiceSpy },
        { provide: FlueGasService, useValue: flueGasServiceMock },
        { provide: SolidLiquidMaterialDbService, useValue: { dbSolidLiquidFlueGasMaterials: materials } as Partial<SolidLiquidMaterialDbService> },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    warningsSpy = spyOn(TestBed.inject(FlueGasFormService), 'checkFlueGasByMassWarnings').and.returnValue(makeWarnings());
  });

  describe('initialization', () => {
    it('loads material options and fills the fuel properties from the selected fuel', () => {
      createComponent();
      expect(component.options).toBe(MATERIALS);
      expect(component.byMassForm.controls.carbon.value).toBe(75);
    });

    it('calculates O2 from excess air with the default method', () => {
      createComponent();
      expect(phastServiceSpy.flueGasByMassCalculateO2).toHaveBeenCalled();
      expect(component.byMassForm.controls.o2InFlueGas.value).toBe(3);
    });

    it('publishes the baseline data built from the form', () => {
      createComponent();
      expect(flueGasServiceMock.baselineData.getValue().flueGasByMass.carbon).toBe(75);
    });

    it('publishes to modification data when not baseline', () => {
      createComponent({ isBaseline: false });
      expect(flueGasServiceMock.modificationData.getValue().flueGasByMass.carbon).toBe(75);
    });
  });

  describe('fuel options and add fuel link', () => {
    it('renders one option per material', () => {
      createComponent();
      const options = Array.from(query('#gasTypeId').querySelectorAll('option')).map((o: HTMLElement) => o.textContent.trim());
      expect(options).toEqual(['Bituminous Coal', 'Fuel Oil #2']);
    });

    it('shows the add fuel link outside the modal', () => {
      createComponent({ inModal: false });
      expect(query('#materialHelp')).not.toBeNull();
    });

    it('hides the add fuel link in the modal', () => {
      createComponent({ inModal: true });
      expect(query('#materialHelp')).toBeNull();
    });

    it('renders both oxygen calculation methods', () => {
      createComponent();
      const options = Array.from(query('#oxygenCalculationMethod').querySelectorAll('option')).map((o: HTMLElement) => o.textContent.trim());
      expect(options).toEqual(['Excess Air', 'Oxygen In Flue Gas']);
    });
  });

  describe('higher heating value', () => {
    function getHeatingValueText(): string {
      const groups: Array<HTMLElement> = Array.from(fixture.nativeElement.querySelectorAll('.form-group'));
      const group = groups.find((g: HTMLElement) => g.querySelector('label').textContent.includes('Higher Heating Value'));
      return collapseWhitespace(group.querySelector('div.text-center').textContent);
    }

    it('shows the heating value in Btu/lb for Imperial', () => {
      createComponent({ settings: makeSettings('Imperial') });
      expect(getHeatingValueText()).toBe('13,000 Btu/lb');
    });

    it('shows the converted heating value in kJ/kg for Metric', () => {
      createComponent({ settings: makeSettings('Metric') });
      expect(getHeatingValueText()).toBe('30,238.5 kJ/kg');
    });

    it('shows dashes when there is no heating value', () => {
      materials.next([]);
      createComponent();
      expect(getHeatingValueText()).toBe('— —');
    });
  });

  describe('fuel temperature units', () => {
    it('shows only Fahrenheit for Imperial', () => {
      createComponent({ settings: makeSettings('Imperial') });
      expect(getUnitText('fuelTemperature')).toEqual(['℉']);
    });

    it('shows only Celsius for Metric', () => {
      createComponent({ settings: makeSettings('Metric') });
      expect(getUnitText('fuelTemperature')).toEqual(['℃']);
    });

    it('shows no unit for another unit system', () => {
      createComponent({ settings: makeSettings('Other') });
      expect(getUnitText('fuelTemperature')).toEqual([]);
    });
  });

  describe('oxygen calculation method visibility', () => {
    it('shows excess air and hides O2 in flue gas for the excess air method', () => {
      createComponent();
      expect(query('#excessAirPercentage')).not.toBeNull();
      expect(query('#o2InFlueGas')).toBeNull();
    });

    it('shows O2 in flue gas and hides excess air for the oxygen method', () => {
      createComponent();
      useOxygenMethod();
      expect(query('#o2InFlueGas')).not.toBeNull();
      expect(query('#excessAirPercentage')).toBeNull();
    });

    it('shows the O2 warning only with the oxygen method', () => {
      createComponent();
      setWarnings(makeWarnings({ o2Warning: 'O2 is high' }));
      expect(fixture.nativeElement.textContent).not.toContain('O2 is high');
      useOxygenMethod();
      setWarnings(makeWarnings({ o2Warning: 'O2 is high' }));
      expect(fixture.nativeElement.textContent).toContain('O2 is high');
    });

    it('hides the O2 warning with the oxygen method when there is no warning', () => {
      createComponent();
      useOxygenMethod();
      expect(getFormGroup('o2InFlueGas').querySelector('.alert-warning')).toBeNull();
    });

    it('shows the O2 required message for an empty dirty value', () => {
      createComponent();
      useOxygenMethod();
      setDirtyValue('o2InFlueGas', null);
      expect(getErrorMessages('o2InFlueGas')).toEqual(['Value Required']);
    });
  });

  describe('flue gas temperature warning', () => {
    it('hides the warning when there is none', () => {
      createComponent();
      expect(getFormGroup('flueGasTemperature').querySelector('.alert-warning')).toBeNull();
    });

    it('shows the warning when there is one', () => {
      createComponent();
      setWarnings(makeWarnings({ flueGasTemp: 'Flue gas may condense' }));
      expect(collapseWhitespace(getFormGroup('flueGasTemperature').querySelector('.alert-warning').textContent)).toBe('Flue gas may condense');
    });
  });

  describe('validation messages', () => {
    beforeEach(() => createComponent());

    it('shows no error blocks for a valid form', () => {
      expect(fixture.nativeElement.querySelectorAll('.alert-danger').length).toBe(0);
    });

    REQUIRED_FIELDS.forEach((field: string) => {
      it(`shows only the required message for an empty dirty ${field}`, () => {
        setDirtyValue(field, null);
        expect(getErrorMessages(field)).toEqual(['Value Required']);
      });
    });

    it('shows the excess air required message', () => {
      setDirtyValue('excessAirPercentage', null);
      expect(getErrorMessages('excessAirPercentage')).toEqual(['Value Required']);
    });

    it('shows the excess air greater than zero message', () => {
      component.byMassForm.controls.excessAirPercentage.setErrors({ greaterThan: 0 });
      component.byMassForm.controls.excessAirPercentage.markAsDirty();
      fixture.detectChanges();
      expect(getErrorMessages('excessAirPercentage')).toEqual(['Value must be greater than than 0.']);
    });

    it('shows the min and max messages when flue gas is colder than combustion air', () => {
      component.byMassForm.controls.flueGasTemperature.setValue(50);
      component.calculate();
      fixture.detectChanges();
      expect(getErrorMessages('flueGasTemperature')).toEqual(["Value can't be less than Combustion Temperature (65 F)."]);
      expect(getErrorMessages('combustionAirTemperature')).toEqual(["Value can't be greater than Flue Gas Temperature (50 F)."]);
    });

    PERCENT_FIELDS.forEach((field: string) => {
      it(`shows the ${field} max message`, () => {
        setDirtyValue(field, 101);
        expect(getErrorMessages(field)).toEqual(["Value can't be greater than 100 %."]);
      });

      it(`shows the ${field} min message`, () => {
        setDirtyValue(field, -1);
        expect(getErrorMessages(field)).toEqual(["Value can't be less than 0 %."]);
      });
    });

    it('shows the fuel consumption min message', () => {
      setDirtyValue('heatInput', -1);
      expect(getErrorMessages('heatInput')).toEqual(["Value can't be less than 0 MMBtu/hr"]);
    });
  });

  describe('fuel consumption visibility', () => {
    const CASES: Array<[description: string, inputs: MassFormInputs, shown: boolean]> = [
      ['baseline outside the modal', { isBaseline: true, inModal: false }, true],
      ['baseline in the modal', { isBaseline: true, inModal: true }, false],
      ['modification outside the modal', { isBaseline: false, inModal: false }, false],
    ];
    CASES.forEach(([description, inputs, shown]) => {
      it(`${shown ? 'shows' : 'hides'} fuel consumption for ${description}`, () => {
        createComponent(inputs);
        expect(query('#heatInput') !== null).toBe(shown);
      });
    });
  });

  describe('modals', () => {
    beforeEach(() => createComponent());

    it('hides both modal contents by default', () => {
      expect(query('app-solid-liquid-flue-gas-material')).toBeNull();
      expect(query('app-flue-gas-moisture-modal')).toBeNull();
    });

    it('shows the material modal content when opened and hides it when closed', () => {
      component.showMaterialModal();
      fixture.detectChanges();
      expect(query('app-solid-liquid-flue-gas-material')).not.toBeNull();
      expect(flueGasServiceMock.modalOpen.getValue()).toBeTrue();
      component.hideMaterialModal();
      fixture.detectChanges();
      expect(query('app-solid-liquid-flue-gas-material')).toBeNull();
      expect(flueGasServiceMock.modalOpen.getValue()).toBeFalse();
    });

    it('selects a newly added material when the material modal closes', () => {
      component.showMaterialModal();
      component.hideMaterialModal({ substance: 'Fuel Oil #2' });
      expect(component.byMassForm.controls.gasTypeId.value).toBe(2);
    });

    it('shows the moisture modal content when opened and hides it when closed', () => {
      component.showMoistureModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-moisture-modal')).not.toBeNull();
      component.hideMoistureModal(2.346);
      fixture.detectChanges();
      expect(query('app-flue-gas-moisture-modal')).toBeNull();
      expect(component.byMassForm.controls.moistureInAirCombustion.value).toBe(2.35);
    });
  });

  describe('form state', () => {
    it('disables the form when deselected and enables it when selected again', () => {
      createComponent();
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.byMassForm.disabled).toBeTrue();
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.byMassForm.enabled).toBeTrue();
    });
  });

  describe('user actions', () => {
    it('publishes the modal fuel field name when focused in the modal', () => {
      createComponent({ inModal: true });
      component.focusField('gasTypeId');
      expect(flueGasServiceMock.currentField.getValue()).toBe('gasTypeIdModal');
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form after destroy', () => {
      createComponent();
      const formBeforeDestroy = component.byMassForm;
      fixture.destroy();
      flueGasServiceMock.resetData.next(true);
      expect(component.byMassForm).toBe(formBeforeDestroy);
    });
  });
});
