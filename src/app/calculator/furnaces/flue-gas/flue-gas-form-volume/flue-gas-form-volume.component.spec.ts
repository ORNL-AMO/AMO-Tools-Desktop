import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { FlueGasFormVolumeComponent } from './flue-gas-form-volume.component';
import { FlueGasService } from '../flue-gas.service';
import { FlueGasFormService } from '../flue-gas-form.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { FlueGasMaterialDbService } from '../../../../indexedDb/flue-gas-material-db.service';
import { FlueGasMaterial } from '../../../../shared/models/materials';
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

function makeMaterial(id: number, substance: string, heatingValue: number): FlueGasMaterial {
  return {
    id, substance, heatingValue,
    C2H6: 1, C3H8: 1, C4H10_CnH2n: 1, CH4: 90, CO: 0, CO2: 1, H2: 1, H2O: 0, N2: 5, O2: 0, SO2: 0,
    heatingValueVolume: 0, specificGravity: 0.6,
  };
}

const MATERIALS: Array<FlueGasMaterial> = [
  makeMaterial(1, 'Typical Natural Gas - US', 22030),
  makeMaterial(2, 'Coke Oven Gas', 19200),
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

interface VolumeFormInputs {
  settings?: Settings;
  isBaseline?: boolean;
  inModal?: boolean;
  selected?: boolean;
  inTreasureHunt?: boolean;
  selectedFuelId?: number;
}

// fields whose only validator message is "Value Required"
const REQUIRED_FIELDS: Array<string> = ['flueGasTemperature', 'ambientAirTemp', 'combustionAirTemperature', 'fuelTemperature', 'moistureInAirCombustion', 'heatInput'];

describe('FlueGasFormVolumeComponent', () => {
  let component: FlueGasFormVolumeComponent;
  let fixture: ComponentFixture<FlueGasFormVolumeComponent>;
  let flueGasServiceMock: Partial<FlueGasService>;
  let materials: BehaviorSubject<Array<FlueGasMaterial>>;
  let formService: FlueGasFormService;
  let warningsSpy: jasmine.Spy;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function getFormGroup(field: string): HTMLElement {
    return query(`#${field}`).closest('.form-group') as HTMLElement;
  }

  function getErrorMessages(field: string, alertClass: string = 'alert-danger'): Array<string> {
    const block = getFormGroup(field).querySelector(`.${alertClass}`);
    return block ? Array.from(block.children).map((span: Element) => collapseWhitespace(span.textContent)) : [];
  }

  function setDirtyValue(field: string, value: number): void {
    component.byVolumeForm.controls[field].setValue(value);
    component.byVolumeForm.controls[field].markAsDirty();
    fixture.detectChanges();
  }

  function setWarnings(warnings: FlueGasWarnings): void {
    warningsSpy.and.returnValue(warnings);
    component.calculate();
    fixture.detectChanges();
  }

  function useOxygenMethod(): void {
    component.byVolumeForm.controls.oxygenCalculationMethod.setValue('Oxygen In Flue Gas');
    component.changeMethod();
    fixture.detectChanges();
  }

  function createComponent(inputs: VolumeFormInputs = {}): void {
    fixture = TestBed.createComponent(FlueGasFormVolumeComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', inputs.settings ?? makeSettings());
    fixture.componentRef.setInput('isBaseline', inputs.isBaseline ?? true);
    fixture.componentRef.setInput('inModal', inputs.inModal ?? false);
    fixture.componentRef.setInput('selected', inputs.selected ?? true);
    fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt ?? false);
    if (inputs.selectedFuelId !== undefined) {
      fixture.componentRef.setInput('selectedFuelId', inputs.selectedFuelId);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    materials = new BehaviorSubject<Array<FlueGasMaterial>>(MATERIALS);
    flueGasServiceMock = {
      baselineData: new BehaviorSubject<FlueGas>(undefined),
      modificationData: new BehaviorSubject<FlueGas>(undefined),
      resetData: new BehaviorSubject<boolean>(undefined),
      generateExample: new BehaviorSubject<boolean>(undefined),
      currentField: new BehaviorSubject<string>('default'),
      modalOpen: new BehaviorSubject<boolean>(false),
    };
    const convertUnitsServiceSpy = jasmine.createSpyObj('ConvertUnitsService', ['value']);
    convertUnitsServiceSpy.value.and.returnValue({ from: () => ({ to: () => 51240.5 }) });

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [FlueGasFormVolumeComponent, SettingsLabelStubPipe, BsModalStubDirective],
      providers: [
        FlueGasFormService,
        UntypedFormBuilder,
        { provide: ConvertUnitsService, useValue: convertUnitsServiceSpy },
        { provide: FlueGasService, useValue: flueGasServiceMock },
        { provide: FlueGasMaterialDbService, useValue: { dbFlueGasMaterials: materials } as Partial<FlueGasMaterialDbService> },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    formService = TestBed.inject(FlueGasFormService);
    warningsSpy = spyOn(formService, 'checkFlueGasByVolumeWarnings').and.returnValue(makeWarnings());
  });

  describe('initialization', () => {
    it('loads material options and fills the fuel properties from the selected fuel', () => {
      createComponent();
      expect(component.options).toBe(MATERIALS);
      expect(component.byVolumeForm.controls.gasTypeId.value).toBe(1);
      expect(component.byVolumeForm.controls.CH4.value).toBe(90);
    });

    it('publishes the baseline data built from the form', () => {
      createComponent();
      expect(flueGasServiceMock.baselineData.getValue().flueGasByVolume.gasTypeId).toBe(1);
    });

    it('publishes to modification data when not baseline', () => {
      createComponent({ isBaseline: false });
      expect(flueGasServiceMock.modificationData.getValue().flueGasByVolume.gasTypeId).toBe(1);
    });

    it('locks the fuel to the selected fuel id', () => {
      createComponent({ selectedFuelId: 2 });
      expect(component.byVolumeForm.controls.gasTypeId.value).toBe(2);
      expect(component.byVolumeForm.controls.gasTypeId.disabled).toBeTrue();
    });
  });

  describe('fuel options and add fuel link', () => {
    it('renders one option per material', () => {
      createComponent();
      const options = Array.from(query('#gasTypeId').querySelectorAll('option')).map((o: HTMLElement) => o.textContent.trim());
      expect(options).toEqual(['Typical Natural Gas - US', 'Coke Oven Gas']);
    });

    it('updates the options when materials change', () => {
      createComponent();
      materials.next([MATERIALS[1]]);
      fixture.detectChanges();
      expect(query('#gasTypeId').querySelectorAll('option').length).toBe(1);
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
      expect(getHeatingValueText()).toBe('22,030 Btu/lb');
    });

    it('shows the converted heating value in kJ/kg for Metric', () => {
      createComponent({ settings: makeSettings('Metric') });
      expect(getHeatingValueText()).toBe('51,240.5 kJ/kg');
    });

    it('shows dashes when there is no heating value', () => {
      materials.next([]);
      createComponent();
      expect(getHeatingValueText()).toBe('— —');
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
      expect(getErrorMessages('o2InFlueGas', 'alert-warning')).toEqual(['Value Required']);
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
      component.byVolumeForm.controls.excessAirPercentage.setErrors({ greaterThan: 0 });
      component.byVolumeForm.controls.excessAirPercentage.markAsDirty();
      fixture.detectChanges();
      expect(getErrorMessages('excessAirPercentage')).toEqual(['Value must be greater than than 0.']);
    });

    it('shows the min and max messages when flue gas is colder than combustion air', () => {
      component.byVolumeForm.controls.flueGasTemperature.setValue(50);
      component.calculate();
      fixture.detectChanges();
      expect(getErrorMessages('flueGasTemperature')).toEqual(["Value can't be less than Combustion Temperature (65F)."]);
      expect(getErrorMessages('combustionAirTemperature')).toEqual(["Value can't be greater than Flue Gas Temperature (50 F)."]);
    });

    it('shows the moisture max message', () => {
      setDirtyValue('moistureInAirCombustion', 101);
      expect(getErrorMessages('moistureInAirCombustion')).toEqual(["Value can't be greater than 100 %."]);
    });

    it('shows the moisture min message', () => {
      setDirtyValue('moistureInAirCombustion', -1);
      expect(getErrorMessages('moistureInAirCombustion')).toEqual(["Value can't be less than 0 %."]);
    });

    it('shows the fuel consumption min message', () => {
      setDirtyValue('heatInput', -1);
      expect(getErrorMessages('heatInput')).toEqual(["Value can't be less than 0 MMBtu/hr"]);
    });
  });

  describe('fuel consumption visibility', () => {
    const CASES: Array<[description: string, inputs: VolumeFormInputs, shown: boolean]> = [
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
      expect(query('app-flue-gas-material')).toBeNull();
      expect(query('app-flue-gas-moisture-modal')).toBeNull();
    });

    it('shows the material modal content when opened and hides it when closed', () => {
      component.showMaterialModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-material')).not.toBeNull();
      expect(flueGasServiceMock.modalOpen.getValue()).toBeTrue();
      component.hideMaterialModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-material')).toBeNull();
      expect(flueGasServiceMock.modalOpen.getValue()).toBeFalse();
    });

    it('selects a newly added material when the material modal closes', () => {
      component.showMaterialModal();
      component.hideMaterialModal({ substance: 'Coke Oven Gas' });
      expect(component.byVolumeForm.controls.gasTypeId.value).toBe(2);
    });

    it('shows the moisture modal content when opened and hides it when closed', () => {
      component.showMoistureModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-moisture-modal')).not.toBeNull();
      component.hideMoistureModal(2.346);
      fixture.detectChanges();
      expect(query('app-flue-gas-moisture-modal')).toBeNull();
      expect(component.byVolumeForm.controls.moistureInAirCombustion.value).toBe(2.35);
    });
  });

  describe('form state', () => {
    it('disables the form when deselected and enables it when selected again', () => {
      createComponent();
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.byVolumeForm.disabled).toBeTrue();
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.byVolumeForm.enabled).toBeTrue();
    });

    it('keeps the fuel disabled for a treasure hunt modification', () => {
      createComponent({ inTreasureHunt: true, isBaseline: false });
      expect(component.byVolumeForm.controls.gasTypeId.disabled).toBeTrue();
    });
  });

  describe('baseline fuel observer', () => {
    it('copies the baseline fuel into the modification form', () => {
      createComponent({ isBaseline: false });
      flueGasServiceMock.baselineData.next({ flueGasByVolume: { gasTypeId: 2 } } as FlueGas);
      expect(component.byVolumeForm.controls.gasTypeId.value).toBe(2);
    });
  });

  describe('user actions', () => {
    it('publishes the modal fuel field name when focused in the modal', () => {
      createComponent({ inModal: true });
      component.focusField('gasTypeId');
      expect(flueGasServiceMock.currentField.getValue()).toBe('gasTypeIdModal');
    });

    it('publishes the field name when focused outside the modal', () => {
      createComponent();
      component.focusField('gasTypeId');
      expect(flueGasServiceMock.currentField.getValue()).toBe('gasTypeId');
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form after destroy', () => {
      createComponent({ isBaseline: false });
      const formBeforeDestroy = component.byVolumeForm;
      fixture.destroy();
      flueGasServiceMock.resetData.next(true);
      flueGasServiceMock.generateExample.next(true);
      expect(component.byVolumeForm).toBe(formBeforeDestroy);
    });
  });
});
