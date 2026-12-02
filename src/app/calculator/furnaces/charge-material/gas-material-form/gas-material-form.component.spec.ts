import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule, ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BehaviorSubject, of } from 'rxjs';
import { GasMaterialFormComponent } from './gas-material-form.component';
import { GasMaterialFormService } from './gas-material-form.service';
import { ChargeMaterialService } from '../charge-material.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { GasLoadMaterialDbService } from '../../../../indexedDb/gas-load-material-db.service';
import { GasLoadChargeMaterial } from '../../../../shared/models/materials';
import { ChargeMaterial, ChargeMaterialOutput, ChargeMaterialResult, GasChargeMaterial } from '../../../../shared/models/phast/losses/chargeMaterial';
import { Settings } from '../../../../shared/models/settings';

@Directive({
  selector: '[bsModal]',
  exportAs: 'bs-modal',
  standalone: false,
})
class BsModalStubDirective {
  show = jasmine.createSpy('show');
  hide = jasmine.createSpy('hide');
}

const IMPERIAL = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC = { unitsOfMeasure: 'Metric' } as Settings;

const MATERIALS: Array<GasLoadChargeMaterial> = [
  { id: 1, substance: 'Air', specificHeatVapor: 0.24 },
  { id: 2, substance: 'Nitrogen', specificHeatVapor: 0.25 },
];

function makeGas(overrides: Partial<GasChargeMaterial> = {}): ChargeMaterial {
  return {
    name: 'Material #1',
    chargeMaterialType: 'Gas',
    gasChargeMaterial: {
      materialId: 1,
      thermicReactionType: 0,
      specificHeatGas: 0.24,
      feedRate: 1000,
      percentVapor: 0,
      initialTemperature: 70,
      dischargeTemperature: 300,
      specificHeatVapor: 0.5,
      percentReacted: 0,
      reactionHeat: 0,
      additionalHeat: 0,
      ...overrides
    }
  };
}

function makeOutput(baselineLosses: Array<ChargeMaterialResult> = [], modificationLosses: Array<ChargeMaterialResult> = []): ChargeMaterialOutput {
  return {
    baseline: { totalFuelCost: 0, totalFuelUse: 0, grossLoss: 0, losses: baselineLosses },
    modification: { totalFuelCost: 0, totalFuelUse: 0, grossLoss: 0, losses: modificationLosses },
    fuelSavings: 0,
    costSavings: 0,
  };
}

function makeLossResult(grossLoss: number): ChargeMaterialResult {
  return { heatRequired: 1, netHeatLoss: 1, endoExoHeat: 0, grossLoss, fuelUse: 0, fuelCost: 0 };
}

type ServiceSpy = jasmine.SpyObj<ChargeMaterialService> & {
  baselineData: BehaviorSubject<Array<ChargeMaterial>>;
  modificationData: BehaviorSubject<Array<ChargeMaterial>>;
  output: BehaviorSubject<ChargeMaterialOutput>;
  collapseMapping: BehaviorSubject<{ [index: number]: boolean }>;
  resetData: BehaviorSubject<boolean>;
  generateExample: BehaviorSubject<boolean>;
  modalOpen: BehaviorSubject<boolean>;
  currentField: BehaviorSubject<string>;
};

function makeServiceSpy(): ServiceSpy {
  const spy = jasmine.createSpyObj('ChargeMaterialService', ['updateDataArray']) as ServiceSpy;
  spy.baselineData = new BehaviorSubject([makeGas()]);
  spy.modificationData = new BehaviorSubject([makeGas()]);
  spy.output = new BehaviorSubject(makeOutput());
  spy.collapseMapping = new BehaviorSubject({});
  spy.resetData = new BehaviorSubject(undefined);
  spy.generateExample = new BehaviorSubject(undefined);
  spy.modalOpen = new BehaviorSubject(false);
  spy.currentField = new BehaviorSubject('default');
  return spy;
}

// control -> [imperial unit, metric unit] shown in its input addon
const UNIT_FIELDS: Array<[control: string, imperial: string, metric: string]> = [
  ['materialSpecificHeat', 'Btu/(lb-℉)', 'kJ/(kg-℃)'],
  ['feedRate', 'lb/hr', 'kg/hr'],
  ['initialTemperature', '℉', '℃'],
  ['dischargeTemperature', '℉', '℃'],
  ['specificHeatOfVapor', 'Btu/(lb-℉)', 'kJ/(kg-℃)'],
  ['heatOfReaction', 'Btu/lb', 'kJ/kg'],
  ['additionalHeatRequired', 'Btu/hr', 'kJ/hr'],
];

const PERCENT_FIELDS = ['vaporInGas', 'gasReacted'];

// vaporInGas is excluded: its message always carries a trailing unit (covered separately)
const REQUIRED_FIELDS = [
  'materialSpecificHeat', 'feedRate', 'initialTemperature', 'dischargeTemperature', 'specificHeatOfVapor',
  'gasReacted', 'heatOfReaction', 'additionalHeatRequired',
];

// errors whose message includes a unit that depends on the unit system
const UNIT_ERROR_CASES: Array<{ control: string; value: number; imperial: string; metric: string }> = [
  { control: 'materialSpecificHeat', value: -1, imperial: `Value can't be less than 0 Btu/(lb-℉) .`, metric: `Value can't be less than 0 kJ/(kg-℃) .` },
  { control: 'feedRate', value: 0, imperial: 'Value must be greater than than 0 lb/hr.', metric: 'Value must be greater than than 0 kg/hr.' },
  { control: 'initialTemperature', value: 400, imperial: `Value can't be greater than Charge Outlet Temperature (300 ℉ ).`, metric: `Value can't be greater than Charge Outlet Temperature (300 ℃ ).` },
  { control: 'specificHeatOfVapor', value: -1, imperial: `Value can't be less than 0 Btu/(lb-℉) .`, metric: `Value can't be less than 0 kJ/(kg-℃) .` },
  { control: 'heatOfReaction', value: -1, imperial: `Value can't be less than 0 Btu/lb .`, metric: `Value can't be less than 0 kJ/kg .` },
];

// vaporInGas renders its unit span after every message, so compare each shown span separately
const VAPOR_IN_GAS_CASES: Array<{ value: number; message: string }> = [
  { value: null, message: 'Value Required' },
  { value: -1, message: `Value can't be less than 0` },
  { value: 101, message: `Value can't be greater than 100` },
];

describe('GasMaterialFormComponent', () => {
  let fixture: ComponentFixture<GasMaterialFormComponent>;
  let component: GasMaterialFormComponent;
  let service: ServiceSpy;
  let dbService: jasmine.SpyObj<GasLoadMaterialDbService>;
  let formService: GasMaterialFormService;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function text(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function formGroupFor(control: string): HTMLElement {
    return query(`[formControlName="${control}"]`).closest('.form-group') as HTMLElement;
  }

  function unitText(control: string): string {
    const units = query(`[formControlName="${control}"]`).closest('.input-group').querySelectorAll('.units');
    return Array.from(units).map(u => text(u)).join('|');
  }

  function errorText(control: string): string | null {
    const error = formGroupFor(control).querySelector('.alert-danger');
    return error ? text(error) : null;
  }

  function setDirtyValue(control: string, value: any): void {
    component.chargeMaterialForm.controls[control].setValue(value);
    component.chargeMaterialForm.controls[control].markAsDirty();
    fixture.detectChanges();
  }

  async function createComponent(options: { isBaseline?: boolean; index?: number; settings?: Settings; selected?: boolean } = {}): Promise<void> {
    fixture = TestBed.createComponent(GasMaterialFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', options.settings ?? IMPERIAL);
    fixture.componentRef.setInput('isBaseline', options.isBaseline ?? true);
    fixture.componentRef.setInput('index', options.index ?? 0);
    fixture.componentRef.setInput('selected', options.selected ?? true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = makeServiceSpy();
    dbService = jasmine.createSpyObj('GasLoadMaterialDbService', ['getAllWithObservable']);
    dbService.getAllWithObservable.and.returnValue(of(MATERIALS));
    await TestBed.configureTestingModule({
      declarations: [GasMaterialFormComponent, BsModalStubDirective],
      imports: [FormsModule, ReactiveFormsModule],
      providers: [
        UntypedFormBuilder,
        GasMaterialFormService,
        ConvertUnitsService,
        { provide: ChargeMaterialService, useValue: service },
        { provide: GasLoadMaterialDbService, useValue: dbService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    formService = TestBed.inject(GasMaterialFormService);
  });

  describe('initialization', () => {
    it('builds the baseline form from the baseline item and pushes it back', async () => {
      service.baselineData.next([makeGas(), makeGas({ feedRate: 2500 })]);
      await createComponent({ index: 1 });
      expect(component.idString).toBe('baseline_1');
      expect(component.chargeMaterialForm.controls.feedRate.value).toBe(2500);
      expect(service.updateDataArray).toHaveBeenCalledWith(jasmine.objectContaining({ chargeMaterialType: 'Gas' }), 1, true);
    });

    it('builds the modification form and reads the baseline material type', async () => {
      service.modificationData.next([makeGas({ feedRate: 333 })]);
      await createComponent({ isBaseline: false });
      expect(component.idString).toBe('modification_0');
      expect(component.chargeMaterialType).toBe('Gas');
      expect(component.chargeMaterialForm.controls.feedRate.value).toBe(333);
    });

    it('loads the material list', async () => {
      await createComponent();
      expect(component.materialTypes).toEqual(MATERIALS);
    });

    it('disables the form when not selected', async () => {
      await createComponent({ selected: false });
      expect(component.chargeMaterialForm.disabled).toBeTrue();
    });

    it('takes the loss result for its index', async () => {
      const result = makeLossResult(5);
      service.output.next(makeOutput([makeLossResult(1), result]));
      service.baselineData.next([makeGas(), makeGas()]);
      await createComponent({ index: 1 });
      expect(component.lossResult).toBe(result);
    });
  });

  describe('reactive observers', () => {
    it('rebuilds the form on reset', async () => {
      await createComponent();
      service.baselineData.next([makeGas({ feedRate: 4321 })]);
      service.resetData.next(true);
      expect(component.chargeMaterialForm.controls.feedRate.value).toBe(4321);
    });

    it('collapses when the collapse mapping for its index changes', async () => {
      await createComponent();
      service.collapseMapping.next({ 0: true });
      expect(component.collapseMaterial).toBeTrue();
    });
  });

  describe('calculation triggers', () => {
    it('sends updated form values on calculate', async () => {
      await createComponent();
      service.updateDataArray.calls.reset();
      component.chargeMaterialForm.controls.feedRate.setValue(1234);
      component.calculate();
      expect(service.updateDataArray.calls.mostRecent().args[0].gasChargeMaterial.feedRate).toBe(1234);
      component.chargeMaterialForm.controls.feedRate.setValue(99);
      component.calculate();
      expect(service.updateDataArray.calls.mostRecent().args[0].gasChargeMaterial.feedRate).toBe(99);
    });

    it('applies the selected material specific heat', async () => {
      await createComponent();
      component.chargeMaterialForm.controls.materialId.setValue(2);
      component.setProperties();
      expect(component.chargeMaterialForm.controls.materialSpecificHeat.value).toBe(0.25);
    });
  });

  describe('template visibility: collapse and modification type', () => {
    it('shows the form and hides the type select on the baseline', async () => {
      await createComponent();
      expect(query('form')).not.toBeNull();
      expect(query('#materialType')).toBeNull();
    });

    it('shows the disabled type select on the modification', async () => {
      await createComponent({ isBaseline: false });
      expect(query('form')).not.toBeNull();
      expect(query('#materialType')).not.toBeNull();
    });

    it('hides the form and type select when collapsed', async () => {
      service.collapseMapping.next({ 0: true });
      await createComponent({ isBaseline: false });
      expect(query('form')).toBeNull();
      expect(query('#materialType')).toBeNull();
    });

    it('hides the form when collapsed on the baseline', async () => {
      await createComponent();
      service.collapseMapping.next({ 0: true });
      fixture.detectChanges();
      expect(query('form')).toBeNull();
    });
  });

  describe('template visibility: material options', () => {
    it('renders an option per material', async () => {
      await createComponent();
      const options = Array.from(query('[formControlName="materialId"]').querySelectorAll('option')).map(o => text(o));
      expect(options).toEqual(['Air', 'Nitrogen']);
    });

    it('renders no options when there are no materials', async () => {
      dbService.getAllWithObservable.and.returnValue(of([]));
      await createComponent();
      expect(query('[formControlName="materialId"]').querySelectorAll('option').length).toBe(0);
    });
  });

  describe('template visibility: units', () => {
    UNIT_FIELDS.forEach(([control, imperial, metric]) => {
      it(`shows imperial units for ${control}`, async () => {
        await createComponent({ settings: IMPERIAL });
        expect(unitText(control)).toBe(imperial);
      });

      it(`shows metric units for ${control}`, async () => {
        await createComponent({ settings: METRIC });
        expect(unitText(control)).toBe(metric);
      });
    });

    it('shows no unit-system addons for other unit systems', async () => {
      await createComponent({ settings: { unitsOfMeasure: 'Other' } as Settings });
      UNIT_FIELDS.forEach(([control]) => expect(unitText(control)).toBe(''));
    });

    PERCENT_FIELDS.forEach(control => {
      it(`always shows % for ${control}`, async () => {
        await createComponent({ settings: METRIC });
        expect(unitText(control)).toBe('%');
      });
    });
  });

  describe('template visibility: validation messages', () => {
    it('shows no errors for valid values', async () => {
      await createComponent();
      expect(fixture.nativeElement.querySelectorAll('.alert-danger').length).toBe(0);
    });

    it('shows no error for an invalid but pristine value', async () => {
      await createComponent();
      component.chargeMaterialForm.controls.feedRate.setValue(null);
      fixture.detectChanges();
      expect(errorText('feedRate')).toBeNull();
    });

    REQUIRED_FIELDS.forEach(control => {
      it(`shows the required message for ${control}`, async () => {
        await createComponent();
        setDirtyValue(control, null);
        expect(errorText(control)).toBe('Value Required');
      });
    });

    it('shows range messages for gasReacted', async () => {
      await createComponent();
      setDirtyValue('gasReacted', 101);
      expect(errorText('gasReacted')).toBe(`Value can't be greater than 100 %.`);
      setDirtyValue('gasReacted', -1);
      expect(errorText('gasReacted')).toBe(`Value can't be less than 0 %.`);
    });

    UNIT_ERROR_CASES.forEach(({ control, value, imperial, metric }) => {
      it(`shows the imperial message for ${control} = ${value}`, async () => {
        await createComponent({ settings: IMPERIAL });
        setDirtyValue(control, value);
        expect(errorText(control)).toBe(imperial);
      });

      it(`shows the metric message for ${control} = ${value}`, async () => {
        await createComponent({ settings: METRIC });
        setDirtyValue(control, value);
        expect(errorText(control)).toBe(metric);
      });
    });
  });

  describe('template visibility: vapor in gas messages', () => {
    function errorParts(): string[] {
      const error = formGroupFor('vaporInGas').querySelector('.alert-danger');
      return error ? Array.from(error.children).map(c => text(c)) : [];
    }

    VAPOR_IN_GAS_CASES.forEach(({ value, message }) => {
      it(`shows "${message}" with the imperial unit for ${value}`, async () => {
        await createComponent({ settings: IMPERIAL });
        setDirtyValue('vaporInGas', value);
        expect(errorParts()).toEqual([message, 'Btu/(lb-℉)']);
      });

      it(`shows "${message}" with the metric unit for ${value}`, async () => {
        await createComponent({ settings: METRIC });
        setDirtyValue('vaporInGas', value);
        expect(errorParts()).toEqual([message, 'kJ/(kg-℃)']);
      });
    });

    it('shows no message for a valid value', async () => {
      await createComponent();
      setDirtyValue('vaporInGas', 50);
      expect(errorParts()).toEqual([]);
    });
  });

  describe('template visibility: loss result', () => {
    it('hides the loss result when there is none', async () => {
      await createComponent();
      expect(query('app-material-loss-result')).toBeNull();
    });

    it('shows the loss result for its index', async () => {
      service.output.next(makeOutput([makeLossResult(2)]));
      await createComponent();
      expect(query('app-material-loss-result')).not.toBeNull();
    });

    it('uses the modification losses on the modification side', async () => {
      service.output.next(makeOutput([makeLossResult(2)], []));
      await createComponent({ isBaseline: false });
      expect(query('app-material-loss-result')).toBeNull();
      service.output.next(makeOutput([], [makeLossResult(3)]));
      fixture.detectChanges();
      expect(query('app-material-loss-result')).not.toBeNull();
    });

    it('stays visible while collapsed', async () => {
      service.output.next(makeOutput([makeLossResult(2)]));
      service.collapseMapping.next({ 0: true });
      await createComponent();
      expect(query('form')).toBeNull();
      expect(query('app-material-loss-result')).not.toBeNull();
    });
  });

  describe('template visibility: new material modal', () => {
    it('renders the modal content only while open', async () => {
      await createComponent();
      expect(query('app-gas-load-charge-material')).toBeNull();
      component.showMaterialModal();
      fixture.detectChanges();
      expect(query('app-gas-load-charge-material')).not.toBeNull();
      expect(service.modalOpen.getValue()).toBeTrue();
      await component.hideMaterialModal();
      fixture.detectChanges();
      expect(query('app-gas-load-charge-material')).toBeNull();
      expect(service.modalOpen.getValue()).toBeFalse();
    });

    it('selects the newly added material on close', async () => {
      await createComponent();
      component.showMaterialModal();
      await component.hideMaterialModal({ substance: 'Nitrogen' });
      expect(component.chargeMaterialForm.controls.materialId.value).toBe(2);
      expect(component.chargeMaterialForm.controls.materialSpecificHeat.value).toBe(0.25);
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form after destroy and clears the modal flag', async () => {
      await createComponent();
      const getForm = spyOn(formService, 'getGasChargeMaterialForm').and.callThrough();
      service.modalOpen.next(true);
      fixture.destroy();
      service.resetData.next(true);
      service.generateExample.next(true);
      expect(getForm).not.toHaveBeenCalled();
      expect(service.modalOpen.getValue()).toBeFalse();
    });
  });
});
