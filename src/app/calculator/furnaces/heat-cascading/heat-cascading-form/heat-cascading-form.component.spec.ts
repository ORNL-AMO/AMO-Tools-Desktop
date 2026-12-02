import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { HeatCascadingFormComponent } from './heat-cascading-form.component';
import { HeatCascadingService } from '../heat-cascading.service';
import { HeatCascadingFormService } from '../heat-cascading-form.service';
import { PhastService } from '../../../../phast/phast.service';
import { FlueGasMaterialDbService } from '../../../../indexedDb/flue-gas-material-db.service';
import { Settings } from '../../../../shared/models/settings';
import { FlueGasMaterial } from '../../../../shared/models/materials';
import { HeatCascadingInput, HeatCascadingOutput } from '../../../../shared/models/phast/heatCascading';

@Pipe({ name: 'sigFigs', standalone: false })
class SigFigsStubPipe implements PipeTransform {
  transform(value: number): string {
    return String(value);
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

function makeMaterial(id: number, substance: string): FlueGasMaterial {
  return {
    id, substance,
    C2H6: 8.5, C3H8: 0, C4H10_CnH2n: 0, CH4: 87, CO: 0, CO2: 0.4, H2: 0.4, H2O: 0, N2: 3.6, O2: 0.1, SO2: 0,
    heatingValue: 22030, heatingValueVolume: 1032, specificGravity: 0.57,
  };
}

const MATERIALS: Array<FlueGasMaterial> = [makeMaterial(1, 'Typical Natural Gas - US'), makeMaterial(2, 'Coke Oven Gas')];

function makeInput(overrides: Partial<HeatCascadingInput> = {}): HeatCascadingInput {
  return {
    utilityType: 'Natural Gas',
    priFiringRate: 10,
    priExhaustTemperature: 1600,
    priExhaustO2: 3,
    priCombAirTemperature: 80,
    priOpHours: 8000,
    fuelHV: 1032.44,
    fuelTempF: 65,
    ambientAirTempF: 60,
    combAirMoisturePerc: 0,
    secFiringRate: 5,
    secExhaustTemperature: 500,
    secExhaustO2: 3,
    secCombAirTemperature: 80,
    secOpHours: 7000,
    fuelCost: 5,
    materialTypeId: 1,
    gasFuelType: true,
    substance: 'Typical Natural Gas - US',
    CH4: 87, C2H6: 8.5, N2: 3.6, H2: 0.4, C3H8: 0, C4H10_CnH2n: 0, H2O: 0, CO: 0, CO2: 0.4, SO2: 0, O2: 0.1,
    ...overrides,
  };
}

function makeOutput(overrides: Partial<HeatCascadingOutput> = {}): HeatCascadingOutput {
  return {
    priFlueVolume: 0, hxEnergyRate: 0, eqEnergySupply: 0, effOppHours: 0,
    priExcessAir: 15, priAvailableHeat: 60, secExcessAir: 20, secAvailableHeat: 55,
    energySavings: 0, hourlySavings: 0, costSavings: 0,
    ...overrides,
  };
}

const UNIT_CASES: Array<{ field: string, imperial: string, metric: string }> = [
  { field: 'priFiringRate', imperial: 'MMBtu/hr', metric: 'GJ/hr' },
  { field: 'priExhaustTemperature', imperial: '℉', metric: '℃' },
  { field: 'priCombAirTemperature', imperial: '℉', metric: '℃' },
  { field: 'fuelCost', imperial: 'MMBtu', metric: 'GJ' },
  { field: 'fuelHV', imperial: 'Btu/scf', metric: 'MJ/m3' },
  { field: 'secFiringRate', imperial: 'MMBtu/hr', metric: 'GJ/hr' },
  { field: 'secExhaustTemperature', imperial: '℉', metric: '℃' },
  { field: 'secCombAirTemperature', imperial: '℉', metric: '℃' },
];

const ERROR_CASES: Array<{ field: string, value: number, message: string }> = [
  { field: 'priOpHours', value: null, message: 'Value required.' },
  { field: 'priOpHours', value: 9000, message: "Value can't be greater than 8760." },
  { field: 'priOpHours', value: -1, message: "Value can't be less than 0." },
  { field: 'priFiringRate', value: null, message: 'Value Required' },
  { field: 'priFiringRate', value: 0, message: 'Value must be greater than than 0.' },
  { field: 'priExhaustTemperature', value: null, message: 'Value Required' },
  { field: 'priExhaustO2', value: null, message: 'Value required.' },
  { field: 'priExhaustO2', value: 101, message: "Value can't be greater than 100." },
  { field: 'priExhaustO2', value: -1, message: "Value can't be less than 0." },
  { field: 'priCombAirTemperature', value: null, message: 'Value Required' },
  { field: 'secOpHours', value: null, message: 'Value required.' },
  { field: 'secOpHours', value: 9000, message: "Value can't be greater than 8760." },
  { field: 'secOpHours', value: -1, message: "Value can't be less than 0." },
  { field: 'fuelCost', value: null, message: 'Value Required' },
  { field: 'fuelHV', value: null, message: 'Value Required' },
  { field: 'secFiringRate', value: null, message: 'Value Required' },
  { field: 'secFiringRate', value: 0, message: 'Value must be greater than than 0.' },
  { field: 'secExhaustTemperature', value: null, message: 'Value Required' },
  { field: 'secExhaustO2', value: null, message: 'Value required.' },
  { field: 'secExhaustO2', value: 101, message: "Value can't be greater than 100." },
  { field: 'secExhaustO2', value: -1, message: "Value can't be less than 0." },
  { field: 'secCombAirTemperature', value: null, message: 'Value Required' },
];

describe('HeatCascadingFormComponent', () => {
  let component: HeatCascadingFormComponent;
  let fixture: ComponentFixture<HeatCascadingFormComponent>;
  let serviceStub: Partial<HeatCascadingService>;
  let phastSpy: jasmine.SpyObj<PhastService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function formGroup(field: string): HTMLElement {
    return query(`#${field}`).closest('.form-group') as HTMLElement;
  }

  function errorText(field: string): string | null {
    const alert = formGroup(field).querySelector('.alert-danger');
    return alert ? alert.textContent.replace(/\s+/g, ' ').trim() : null;
  }

  function columns(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('form > .col-lg-6'));
  }

  function resultTexts(column: HTMLElement): Array<string> {
    return Array.from(column.querySelectorAll('.form-group.m-0 > div'))
      .map((div: HTMLElement) => div.textContent.replace(/\s+/g, ' ').trim());
  }

  function createComponent(inputs: { unitsOfMeasure?: string, inTreasureHunt?: boolean, inModal?: boolean } = {}): void {
    fixture = TestBed.createComponent(HeatCascadingFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: inputs.unitsOfMeasure ?? 'Imperial' } as Settings);
    if (inputs.inTreasureHunt !== undefined) {
      fixture.componentRef.setInput('inTreasureHunt', inputs.inTreasureHunt);
    }
    if (inputs.inModal !== undefined) {
      fixture.componentRef.setInput('inModal', inputs.inModal);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceStub = {
      heatCascadingInput: new BehaviorSubject<HeatCascadingInput>(makeInput()),
      heatCascadingOutput: new BehaviorSubject<HeatCascadingOutput>(undefined),
      resetData: new BehaviorSubject<boolean>(undefined),
      generateExample: new BehaviorSubject<boolean>(undefined),
      currentField: new BehaviorSubject<string>(undefined),
      modalOpen: new BehaviorSubject<boolean>(false),
    };
    phastSpy = jasmine.createSpyObj('PhastService', ['flueGasByVolumeCalculateHeatingValue']);
    const materialDbStub: Partial<FlueGasMaterialDbService> = { dbFlueGasMaterials: new BehaviorSubject<Array<FlueGasMaterial>>(MATERIALS) };

    await TestBed.configureTestingModule({
      declarations: [HeatCascadingFormComponent, SigFigsStubPipe, BsModalStubDirective],
      imports: [ReactiveFormsModule],
      providers: [
        HeatCascadingFormService,
        { provide: HeatCascadingService, useValue: serviceStub },
        { provide: PhastService, useValue: phastSpy },
        { provide: FlueGasMaterialDbService, useValue: materialDbStub },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('loads the fuel options and builds the form from the service inputs', () => {
      createComponent();
      expect(component.fuelOptions).toBe(MATERIALS);
      expect(component.form.controls.priOpHours.value).toBe(8000);
      expect(component.form.controls.secOpHours.value).toBe(7000);
      expect(component.form.controls.materialTypeId.value).toBe(1);
    });

    it('tracks the output from the service', () => {
      createComponent();
      const output = makeOutput();
      serviceStub.heatCascadingOutput.next(output);
      expect(component.output).toBe(output);
    });
  });

  describe('observers', () => {
    beforeEach(() => createComponent());

    it('rebuilds the form when data is reset', () => {
      serviceStub.heatCascadingInput.next(makeInput({ priOpHours: 100 }));
      serviceStub.resetData.next(true);
      expect(component.form.controls.priOpHours.value).toBe(100);
    });

    it('rebuilds the form when an example is generated', () => {
      serviceStub.heatCascadingInput.next(makeInput({ secOpHours: 200 }));
      serviceStub.generateExample.next(true);
      expect(component.form.controls.secOpHours.value).toBe(200);
    });
  });

  describe('user actions', () => {
    beforeEach(() => createComponent());

    it('calculate pushes the form values to the service', () => {
      component.form.controls.fuelCost.setValue(9);
      component.calculate();
      expect(serviceStub.heatCascadingInput.getValue().fuelCost).toBe(9);
    });

    it('focusField publishes the field', () => {
      component.focusField('fuelCost');
      expect(serviceStub.currentField.getValue()).toBe('fuelCost');
    });

    it('focusField publishes the modal fuel field when in a modal', () => {
      fixture.componentRef.setInput('inModal', true);
      component.focusField('materialTypeId');
      expect(serviceStub.currentField.getValue()).toBe('materialTypeIdModal');
    });

    it('updateOperatingHours patches the primary hours from the primary modal', () => {
      component.openOpHoursModal('primary');
      component.updateOperatingHours({ hoursPerYear: 4000 } as any);
      expect(component.form.controls.priOpHours.value).toBe(4000);
      expect(component.form.controls.secOpHours.value).toBe(7000);
      expect(serviceStub.heatCascadingInput.getValue().priOpHours).toBe(4000);
      expect(component.showPriOpHoursModal).toBeFalse();
    });

    it('updateOperatingHours patches the secondary hours from the secondary modal', () => {
      component.openOpHoursModal('secondary');
      component.updateOperatingHours({ hoursPerYear: 3000 } as any);
      expect(component.form.controls.secOpHours.value).toBe(3000);
      expect(component.form.controls.priOpHours.value).toBe(8000);
      expect(component.showSecOpHoursModal).toBeFalse();
    });

    it('initFlueGasModal opens the flue gas modal', () => {
      component.initFlueGasModal();
      expect(component.showFlueGasModal).toBeTrue();
      expect(component.selectedFuelId).toBe(1);
      expect(serviceStub.modalOpen.getValue()).toBeTrue();
    });

    it('hideFlueGasModal applies the modal data and closes the modal', () => {
      component.initFlueGasModal();
      component.hideFlueGasModal({ calculatedAvailableHeat: 55.55, fuelTempF: 70, ambientAirTempF: 65, combAirMoisturePerc: 1 });
      expect(component.form.controls.fuelTempF.value).toBe(70);
      expect(component.form.controls.ambientAirTempF.value).toBe(65);
      expect(component.form.controls.combAirMoisturePerc.value).toBe(1);
      expect(component.showFlueGasModal).toBeFalse();
      expect(serviceStub.modalOpen.getValue()).toBeFalse();
    });

    it('hideMaterialModal selects the new fuel and closes the modal', () => {
      component.showMaterialModal();
      expect(serviceStub.modalOpen.getValue()).toBeTrue();
      component.hideMaterialModal({ substance: 'Coke Oven Gas' });
      expect(component.form.controls.materialTypeId.value).toBe(2);
      expect(component.form.controls.substance.value).toBe('Coke Oven Gas');
      expect(serviceStub.modalOpen.getValue()).toBeFalse();
    });
  });

  describe('template visibility', () => {
    it('hides the utility type outside a treasure hunt', () => {
      createComponent({ inTreasureHunt: false });
      expect(query('#utilityType')).toBeNull();
    });

    it('shows the utility type in a treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      expect(query('#utilityType')).not.toBeNull();
    });

    it('shows the add new fuel link outside a modal', () => {
      createComponent({ inModal: false });
      expect(query('#materialHelp')).not.toBeNull();
    });

    it('hides the add new fuel link in a modal', () => {
      createComponent({ inModal: true });
      expect(query('#materialHelp')).toBeNull();
    });

    it('renders one option per fuel', () => {
      createComponent();
      const options = Array.from(query('#materialTypeId').querySelectorAll('option')).map((option: HTMLElement) => option.textContent.trim());
      expect(options).toEqual(['Typical Natural Gas - US', 'Coke Oven Gas']);
    });

    UNIT_CASES.forEach(unitCase => {
      it(`shows the imperial unit for ${unitCase.field}`, () => {
        createComponent({ unitsOfMeasure: 'Imperial' });
        const text = formGroup(unitCase.field).querySelector('.input-group').textContent;
        expect(text).toContain(unitCase.imperial);
        expect(text).not.toContain(unitCase.metric);
      });

      it(`shows the metric unit for ${unitCase.field}`, () => {
        createComponent({ unitsOfMeasure: 'Metric' });
        const text = formGroup(unitCase.field).querySelector('.input-group').textContent;
        expect(text).toContain(unitCase.metric);
        expect(text).not.toContain(unitCase.imperial);
      });
    });

    it('shows no errors for pristine invalid fields', () => {
      serviceStub.heatCascadingInput.next(makeInput({ priOpHours: null, fuelCost: null }));
      createComponent();
      expect(component.form.controls.priOpHours.invalid).toBeTrue();
      expect(errorText('priOpHours')).toBeNull();
      expect(errorText('fuelCost')).toBeNull();
    });

    it('shows no error for a dirty valid field', () => {
      createComponent();
      component.form.controls.priOpHours.markAsDirty();
      fixture.detectChanges();
      expect(errorText('priOpHours')).toBeNull();
    });

    ERROR_CASES.forEach(errorCase => {
      it(`shows "${errorCase.message}" for ${errorCase.field} = ${errorCase.value}`, () => {
        createComponent();
        const control = component.form.controls[errorCase.field];
        control.setValue(errorCase.value);
        control.markAsDirty();
        fixture.detectChanges();
        expect(errorText(errorCase.field)).toBe(errorCase.message);
      });
    });

    it('shows the primary op hours calculator unless the secondary modal is open', () => {
      createComponent();
      expect(formGroup('priOpHours').querySelector('.op-hour-addon')).not.toBeNull();
      component.openOpHoursModal('secondary');
      fixture.detectChanges();
      expect(formGroup('priOpHours').querySelector('.op-hour-addon')).toBeNull();
    });

    it('shows the secondary op hours calculator unless the primary modal is open', () => {
      createComponent();
      expect(formGroup('secOpHours').querySelector('.op-hour-addon a')).not.toBeNull();
      component.openOpHoursModal('primary');
      fixture.detectChanges();
      expect(formGroup('secOpHours').querySelector('.op-hour-addon')).toBeNull();
    });

    it('hides the operating hours modal until one is opened', () => {
      createComponent();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    ['primary', 'secondary'].forEach(processName => {
      it(`shows the operating hours modal for the ${processName} process and hides it on close`, () => {
        createComponent();
        component.openOpHoursModal(processName);
        fixture.detectChanges();
        expect(query('app-operating-hours-modal')).not.toBeNull();
        component.closeOperatingHoursModal();
        fixture.detectChanges();
        expect(query('app-operating-hours-modal')).toBeNull();
      });
    });

    it('hides the output blocks without output', () => {
      createComponent();
      columns().forEach(column => expect(column.querySelector('.form-group.m-0')).toBeNull());
    });

    it('shows the primary and secondary output values', () => {
      serviceStub.heatCascadingOutput.next(makeOutput());
      createComponent();
      expect(resultTexts(columns()[0])).toEqual(['60.0 %', '15 %']);
      expect(resultTexts(columns()[1])).toEqual(['55.0 %', '20 %']);
    });

    it('shows dashes for missing output values', () => {
      serviceStub.heatCascadingOutput.next(makeOutput({ priAvailableHeat: 0, priExcessAir: 0, secAvailableHeat: 0, secExcessAir: 0 }));
      createComponent();
      expect(resultTexts(columns()[0])).toEqual(['— —', '— —']);
      expect(resultTexts(columns()[1])).toEqual(['— —', '— —']);
    });

    it('shows the fuel material form only while the material modal is shown', () => {
      createComponent();
      expect(query('app-flue-gas-material')).toBeNull();
      component.showMaterialModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-material')).not.toBeNull();
      component.hideMaterialModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-material')).toBeNull();
    });

    it('shows the flue gas modal content only while it is open', () => {
      createComponent();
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
    it('stops rebuilding the form after destroy', () => {
      createComponent();
      const form = component.form;
      fixture.destroy();
      serviceStub.resetData.next(true);
      expect(component.form).toBe(form);
    });

    it('stops tracking the output after destroy', () => {
      createComponent();
      fixture.destroy();
      serviceStub.heatCascadingOutput.next(makeOutput());
      expect(component.output).toBeUndefined();
    });
  });
});
