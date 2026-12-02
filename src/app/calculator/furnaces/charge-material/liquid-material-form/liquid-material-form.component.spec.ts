import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule, ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BehaviorSubject, of } from 'rxjs';
import { LiquidMaterialFormComponent } from './liquid-material-form.component';
import { LiquidMaterialFormService } from './liquid-material-form.service';
import { ChargeMaterialService } from '../charge-material.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { LiquidLoadMaterialDbService } from '../../../../indexedDb/liquid-load-material-db.service';
import { LiquidLoadChargeMaterial } from '../../../../shared/models/materials';
import { ChargeMaterial, ChargeMaterialOutput, ChargeMaterialResult, LiquidChargeMaterial } from '../../../../shared/models/phast/losses/chargeMaterial';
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

const MATERIALS: Array<LiquidLoadChargeMaterial> = [
  { id: 1, substance: 'Water', latentHeat: 970, specificHeatLiquid: 1, specificHeatVapor: 0.48, vaporizationTemperature: 212 },
  { id: 2, substance: 'Ethanol', latentHeat: 360, specificHeatLiquid: 0.6, specificHeatVapor: 0.4, vaporizationTemperature: 173 },
];

function makeLiquid(overrides: Partial<LiquidChargeMaterial> = {}): ChargeMaterial {
  return {
    name: 'Material #1',
    chargeMaterialType: 'Liquid',
    liquidChargeMaterial: {
      materialId: 1,
      thermicReactionType: 0,
      specificHeatLiquid: 0.5,
      vaporizingTemperature: 500,
      latentHeat: 100,
      specificHeatVapor: 0.3,
      chargeFeedRate: 1000,
      initialTemperature: 70,
      dischargeTemperature: 300,
      percentVaporized: 0,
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
  spy.baselineData = new BehaviorSubject([makeLiquid()]);
  spy.modificationData = new BehaviorSubject([makeLiquid()]);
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
  ['materialSpecificHeatLiquid', 'Btu/(lb-℉)', 'kJ/(kg-℃)'],
  ['materialVaporizingTemperature', '℉', '℃'],
  ['materialLatentHeat', 'Btu/lb', 'kJ/kg'],
  ['materialSpecificHeatVapor', 'Btu/(lb-℉)', 'kJ/(kg-℃)'],
  ['feedRate', 'lb/hr', 'kg/hr'],
  ['initialTemperature', '℉', '℃'],
  ['dischargeTemperature', '℉', '℃'],
  ['heatOfReaction', 'Btu/lb', 'kJ/kg'],
  ['additionalHeatRequired', 'Btu/hr', 'kJ/hr'],
];

const PERCENT_FIELDS = ['liquidVaporized', 'liquidReacted'];

const REQUIRED_FIELDS = [
  'materialSpecificHeatLiquid', 'materialVaporizingTemperature', 'materialLatentHeat', 'materialSpecificHeatVapor',
  'feedRate', 'initialTemperature', 'dischargeTemperature', 'liquidVaporized', 'liquidReacted', 'heatOfReaction',
  'additionalHeatRequired',
];

// errors whose message includes a unit that depends on the unit system
const UNIT_ERROR_CASES: Array<{ control: string; value: number; imperial: string; metric: string }> = [
  { control: 'materialSpecificHeatLiquid', value: -1, imperial: `Value can't be less than 0 Btu/(lb-℉) .`, metric: `Value can't be less than 0 kJ/(kg-℃) .` },
  { control: 'materialLatentHeat', value: -1, imperial: `Value can't be less than 0 Btu/lb .`, metric: `Value can't be less than 0 kJ/kg .` },
  { control: 'materialSpecificHeatVapor', value: -1, imperial: `Value can't be less than 0 Btu/(lb-℉) .`, metric: `Value can't be less than 0 kJ/(kg-℃) .` },
  { control: 'feedRate', value: 0, imperial: 'Value must be greater than than 0 lb/hr.', metric: 'Value must be greater than than 0 kg/hr.' },
  { control: 'initialTemperature', value: 400, imperial: `Value can't be greater than Charge Outlet Temperature (300 ℉ ).`, metric: `Value can't be greater than Charge Outlet Temperature (300 ℃ ).` },
  { control: 'heatOfReaction', value: -1, imperial: `Value can't be less than 0 Btu/lb .`, metric: `Value can't be less than 0 kJ/kg .` },
];

const DISCHARGE_HIGH = 'The Charge Outlet Temperature is higher than the Vaporizing Temperature, please enter proper percentage for charge vaporized.';
const DISCHARGE_LOW = 'The Charge Outlet Temperature is lower than the vaporizing temperature, the percentage for charge liquid vaporized should be 0%.';
const INLET_OVER = 'The Charge Inlet Temperature is higher than the vaporization point, please enter proper percentage for charge vaporized.';
const OUTLET_OVER = 'The Charge Outlet Temperature is higher than the vaporization point, please enter proper percentage for charge vaporized.';

describe('LiquidMaterialFormComponent', () => {
  let fixture: ComponentFixture<LiquidMaterialFormComponent>;
  let component: LiquidMaterialFormComponent;
  let service: ServiceSpy;
  let dbService: jasmine.SpyObj<LiquidLoadMaterialDbService>;
  let formService: LiquidMaterialFormService;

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

  function warningTexts(control: string): string[] {
    return Array.from(formGroupFor(control).querySelectorAll('.alert-warning')).map(w => text(w));
  }

  function setDirtyValue(control: string, value: any): void {
    component.chargeMaterialForm.controls[control].setValue(value);
    component.chargeMaterialForm.controls[control].markAsDirty();
    fixture.detectChanges();
  }

  async function createComponent(options: { isBaseline?: boolean; index?: number; settings?: Settings; selected?: boolean } = {}): Promise<void> {
    fixture = TestBed.createComponent(LiquidMaterialFormComponent);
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
    dbService = jasmine.createSpyObj('LiquidLoadMaterialDbService', ['getAllCustomMaterials']);
    dbService.getAllCustomMaterials.and.returnValue(of(MATERIALS));
    await TestBed.configureTestingModule({
      declarations: [LiquidMaterialFormComponent, BsModalStubDirective],
      imports: [FormsModule, ReactiveFormsModule],
      providers: [
        UntypedFormBuilder,
        LiquidMaterialFormService,
        ConvertUnitsService,
        { provide: ChargeMaterialService, useValue: service },
        { provide: LiquidLoadMaterialDbService, useValue: dbService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    formService = TestBed.inject(LiquidMaterialFormService);
  });

  describe('initialization', () => {
    it('builds the baseline form from the baseline item and pushes it back', async () => {
      service.baselineData.next([makeLiquid(), makeLiquid({ chargeFeedRate: 2500 })]);
      await createComponent({ index: 1 });
      expect(component.idString).toBe('baseline_1');
      expect(component.chargeMaterialForm.controls.feedRate.value).toBe(2500);
      expect(service.updateDataArray).toHaveBeenCalledWith(jasmine.objectContaining({ chargeMaterialType: 'Liquid' }), 1, true);
    });

    it('builds the modification form and reads the baseline material type', async () => {
      service.modificationData.next([makeLiquid({ chargeFeedRate: 333 })]);
      await createComponent({ isBaseline: false });
      expect(component.idString).toBe('modification_0');
      expect(component.chargeMaterialType).toBe('Liquid');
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
      service.baselineData.next([makeLiquid(), makeLiquid()]);
      await createComponent({ index: 1 });
      expect(component.lossResult).toBe(result);
    });
  });

  describe('reactive observers', () => {
    it('rebuilds the form on reset', async () => {
      await createComponent();
      service.baselineData.next([makeLiquid({ chargeFeedRate: 4321 })]);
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
      expect(service.updateDataArray.calls.mostRecent().args[0].liquidChargeMaterial.chargeFeedRate).toBe(1234);
      component.chargeMaterialForm.controls.feedRate.setValue(99);
      component.calculate();
      expect(service.updateDataArray.calls.mostRecent().args[0].liquidChargeMaterial.chargeFeedRate).toBe(99);
    });

    it('applies the selected material properties', async () => {
      await createComponent();
      component.chargeMaterialForm.controls.materialId.setValue(2);
      component.setProperties();
      expect(component.chargeMaterialForm.controls.materialLatentHeat.value).toBe(360);
      expect(component.chargeMaterialForm.controls.materialSpecificHeatLiquid.value).toBe(0.6);
      expect(component.chargeMaterialForm.controls.materialSpecificHeatVapor.value).toBe(0.4);
      expect(component.chargeMaterialForm.controls.materialVaporizingTemperature.value).toBe(173);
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
      expect(options).toEqual(['Water', 'Ethanol']);
    });

    it('renders no options when there are no materials', async () => {
      dbService.getAllCustomMaterials.and.returnValue(of([]));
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

    PERCENT_FIELDS.forEach(control => {
      it(`shows range messages for ${control}`, async () => {
        await createComponent();
        setDirtyValue(control, 101);
        expect(errorText(control)).toBe(`Value can't be greater than 100 %.`);
        setDirtyValue(control, -1);
        expect(errorText(control)).toBe(`Value can't be less than 0 %.`);
      });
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

  describe('template visibility: temperature warnings', () => {
    it('shows no warnings below the vaporizing temperature', async () => {
      await createComponent();
      expect(warningTexts('initialTemperature')).toEqual([]);
      expect(warningTexts('dischargeTemperature')).toEqual([]);
      expect(warningTexts('liquidVaporized')).toEqual([]);
    });

    it('shows the outlet warnings when the outlet is above the vaporizing temperature', async () => {
      service.baselineData.next([makeLiquid({ dischargeTemperature: 600 })]);
      await createComponent();
      expect(warningTexts('initialTemperature')).toEqual([]);
      expect(warningTexts('dischargeTemperature')).toEqual([DISCHARGE_HIGH, OUTLET_OVER]);
      expect(warningTexts('liquidVaporized')).toEqual([DISCHARGE_HIGH]);
    });

    it('shows the inlet warning when the inlet is above the vaporizing temperature', async () => {
      service.baselineData.next([makeLiquid({ initialTemperature: 550, dischargeTemperature: 600 })]);
      await createComponent();
      expect(warningTexts('initialTemperature')).toEqual([INLET_OVER]);
    });

    it('shows the low outlet warning when charge is vaporized below the vaporizing temperature', async () => {
      service.baselineData.next([makeLiquid({ percentVaporized: 10 })]);
      await createComponent();
      expect(warningTexts('dischargeTemperature')).toEqual([DISCHARGE_LOW]);
      expect(warningTexts('liquidVaporized')).toEqual([DISCHARGE_LOW]);
    });

    it('clears the warnings after the inputs are corrected', async () => {
      service.baselineData.next([makeLiquid({ dischargeTemperature: 600 })]);
      await createComponent();
      component.chargeMaterialForm.controls.liquidVaporized.setValue(20);
      component.calculate();
      fixture.detectChanges();
      expect(warningTexts('dischargeTemperature')).toEqual([]);
      expect(warningTexts('liquidVaporized')).toEqual([]);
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
      expect(query('app-liquid-load-charge-material')).toBeNull();
      component.showMaterialModal();
      fixture.detectChanges();
      expect(query('app-liquid-load-charge-material')).not.toBeNull();
      expect(service.modalOpen.getValue()).toBeTrue();
      await component.hideMaterialModal();
      fixture.detectChanges();
      expect(query('app-liquid-load-charge-material')).toBeNull();
      expect(service.modalOpen.getValue()).toBeFalse();
    });

    it('selects the newly added material on close', async () => {
      await createComponent();
      component.showMaterialModal();
      await component.hideMaterialModal({ substance: 'Ethanol' });
      expect(component.chargeMaterialForm.controls.materialId.value).toBe(2);
      expect(component.chargeMaterialForm.controls.materialLatentHeat.value).toBe(360);
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form after destroy and clears the modal flag', async () => {
      await createComponent();
      const getForm = spyOn(formService, 'getLiquidChargeMaterialForm').and.callThrough();
      service.modalOpen.next(true);
      fixture.destroy();
      service.resetData.next(true);
      service.generateExample.next(true);
      expect(getForm).not.toHaveBeenCalled();
      expect(service.modalOpen.getValue()).toBeFalse();
    });
  });
});
