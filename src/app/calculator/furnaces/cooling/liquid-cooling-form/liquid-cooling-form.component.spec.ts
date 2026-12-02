import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { LiquidCoolingFormComponent } from './liquid-cooling-form.component';
import { CoolingService } from '../cooling.service';
import { CoolingFormService } from '../cooling-form.service';
import { Settings } from '../../../../shared/models/settings';
import { CoolingLoss, CoolingLossOutput, CoolingLossResults } from '../../../../shared/models/phast/losses/coolingLoss';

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

function makeLiquidLoss(name: string, overrides: Partial<CoolingLoss['liquidCoolingLoss']> = {}): CoolingLoss {
  return {
    name,
    coolingMedium: 'Liquid',
    liquidCoolingLoss: {
      flowRate: 2500,
      initialTemperature: 80,
      finalTemperature: 280,
      outletTemperature: 280,
      specificHeat: 1,
      correctionFactor: 1,
      density: 8.338,
      ...overrides,
    },
  };
}

function makeOutput(baselineLosses: Array<CoolingLossResults> = [], modificationLosses: Array<CoolingLossResults> = []): CoolingLossOutput {
  return {
    baseline: { totalFuelUse: 0, totalFuelCost: 0, grossLoss: 0, losses: baselineLosses },
    modification: { totalFuelUse: 0, totalFuelCost: 0, grossLoss: 0, losses: modificationLosses },
    fuelSavings: 0,
    costSavings: 0,
  };
}

function makeCoolingService(baselineData: Array<CoolingLoss>, modificationData?: Array<CoolingLoss>, output: CoolingLossOutput = makeOutput()) {
  return jasmine.createSpyObj('CoolingService', ['updateDataArray', 'removeLoss'], {
    baselineData: new BehaviorSubject<Array<CoolingLoss>>(baselineData),
    modificationData: new BehaviorSubject<Array<CoolingLoss>>(modificationData),
    output: new BehaviorSubject<CoolingLossOutput>(output),
    resetData: new BehaviorSubject<boolean>(undefined),
    generateExample: new BehaviorSubject<boolean>(undefined),
    currentField: new BehaviorSubject<string>('default'),
  });
}

const UNIT_CASES: Array<{ control: string, imperial: string, metric: string }> = [
  { control: 'avgSpecificHeat', imperial: 'Btu/(lb-℉)', metric: 'kJ/(kg-℃)' },
  { control: 'density', imperial: 'lb/gal', metric: 'kg/L' },
  { control: 'liquidFlow', imperial: 'gal/min', metric: 'L/min' },
  { control: 'inletTemp', imperial: '℉', metric: '℃' },
  { control: 'outletTemp', imperial: '℉', metric: '℃' },
];

describe('LiquidCoolingFormComponent', () => {
  let component: LiquidCoolingFormComponent;
  let fixture: ComponentFixture<LiquidCoolingFormComponent>;
  let coolingService: any;

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  function formGroupOf(controlName: string): HTMLElement {
    return query(`[formControlName="${controlName}"]`).closest('.form-group');
  }

  function units(controlName: string): Array<string> {
    return Array.from(formGroupOf(controlName).querySelectorAll('.input-group-addon.units'))
      .map((span: HTMLElement) => span.textContent.replace(/\s+/g, '').trim());
  }

  function errorTexts(controlName: string): Array<string> {
    const alert = formGroupOf(controlName).querySelector('.alert-danger');
    if (!alert) {
      return [];
    }
    return Array.from(alert.querySelectorAll('span')).map((span: HTMLElement) => span.textContent.replace(/\s+/g, ' ').trim());
  }

  function warningTexts(controlName: string): Array<string> {
    return Array.from(formGroupOf(controlName).querySelectorAll('.alert-warning'))
      .map((span: HTMLElement) => span.textContent.trim());
  }

  function resultBlocks(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.form-group.m-0'))
      .map((block: HTMLElement) => block.querySelector('div').textContent.replace(/\s+/g, ' ').trim());
  }

  async function setup(options: { isBaseline?: boolean, index?: number, baselineData?: Array<CoolingLoss>,
    modificationData?: Array<CoolingLoss>, output?: CoolingLossOutput, settings?: Settings } = {}) {
    const baselineData = options.baselineData || [makeLiquidLoss('Loss #1')];
    coolingService = makeCoolingService(baselineData, options.modificationData, options.output);
    await TestBed.configureTestingModule({
      declarations: [LiquidCoolingFormComponent, SettingsLabelStubPipe, SigFigsStubPipe],
      imports: [ReactiveFormsModule],
      providers: [
        CoolingFormService,
        UntypedFormBuilder,
        { provide: CoolingService, useValue: coolingService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(LiquidCoolingFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', options.settings || { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.componentRef.setInput('isBaseline', options.isBaseline ?? true);
    fixture.componentRef.setInput('index', options.index ?? 0);
    fixture.componentRef.setInput('selected', true);
    fixture.detectChanges();
  }

  function setInvalid(controlName: string, value: any) {
    const control = component.coolingForm.controls[controlName];
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('builds the baseline form from the liquid loss and pushes it back', async () => {
      await setup();
      expect(component.idString).toBe('_baseline_0');
      expect(component.coolingForm.getRawValue()).toEqual({
        avgSpecificHeat: 1, liquidFlow: 2500, inletTemp: 80, outletTemp: 280, correctionFactor: 1,
        density: 8.338, name: 'Loss #1', coolingMedium: 'Liquid',
      });
      expect(coolingService.updateDataArray).toHaveBeenCalledWith(jasmine.objectContaining({ name: 'Loss #1', coolingMedium: 'Liquid' }), 0, true);
    });

    it('builds a default liquid form when the loss has no liquid data', async () => {
      await setup({ baselineData: [{ name: 'Loss #1', coolingMedium: 'Liquid' }], settings: { unitsOfMeasure: 'Metric' } as Settings });
      expect(component.coolingForm.controls.density.value).toBe(0.999);
      expect(component.coolingForm.controls.avgSpecificHeat.value).toBe(4.187);
    });

    it('builds the modification form from modification data', async () => {
      await setup({
        isBaseline: false, index: 1,
        baselineData: [makeLiquidLoss('Loss #1'), makeLiquidLoss('Loss #2')],
        modificationData: [makeLiquidLoss('Loss #1'), makeLiquidLoss('Loss #2', { flowRate: 1200 })],
      });
      expect(component.idString).toBe('_modification_1');
      expect(component.coolingMedium).toBe('Liquid');
      expect(component.coolingForm.controls.liquidFlow.value).toBe(1200);
      expect(coolingService.updateDataArray).toHaveBeenCalledWith(jasmine.any(Object), 1, false);
    });

    it('rebuilds the form on reset and example generation', async () => {
      await setup();
      coolingService.baselineData.next([makeLiquidLoss('Loss #1', { flowRate: 10 })]);
      coolingService.resetData.next(true);
      expect(component.coolingForm.controls.liquidFlow.value).toBe(10);
      coolingService.baselineData.next([makeLiquidLoss('Loss #1', { flowRate: 20 })]);
      coolingService.generateExample.next(true);
      expect(component.coolingForm.controls.liquidFlow.value).toBe(20);
    });
  });

  describe('calculate', () => {
    it('updates the data array with the current form values', async () => {
      await setup();
      coolingService.updateDataArray.calls.reset();
      component.coolingForm.controls.liquidFlow.setValue(3000);
      component.calculate();
      const loss: CoolingLoss = coolingService.updateDataArray.calls.mostRecent().args[0];
      expect(loss.liquidCoolingLoss.flowRate).toBe(3000);
      expect(coolingService.updateDataArray.calls.mostRecent().args.slice(1)).toEqual([0, true]);
    });

    it('sets a temperature warning when inlet exceeds outlet', async () => {
      await setup();
      expect(component.temperatureWarning).toBeNull();
      component.coolingForm.controls.inletTemp.setValue(300);
      component.calculate();
      expect(component.temperatureWarning).toBe('Inlet temperature is greater than outlet temperature');
    });
  });

  describe('form state', () => {
    it('disables and re-enables the form when selection changes', async () => {
      await setup();
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.coolingForm.disabled).toBeTrue();
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.coolingForm.enabled).toBeTrue();
    });

    it('refreshes the loss result when the index changes', async () => {
      await setup({
        baselineData: [makeLiquidLoss('Loss #1'), makeLiquidLoss('Loss #2')],
        output: makeOutput([{ coolingLoss: 1 }, { coolingLoss: 2 }]),
      });
      fixture.componentRef.setInput('index', 1);
      fixture.detectChanges();
      expect(component.lossResult).toEqual({ coolingLoss: 2 });
    });
  });

  describe('user actions', () => {
    it('removes the loss at its index', async () => {
      await setup({ index: 0 });
      component.removeLoss();
      expect(coolingService.removeLoss).toHaveBeenCalledWith(0);
    });

    it('publishes the focused field', async () => {
      await setup();
      component.focusField('liquidFlow');
      expect(coolingService.currentField.getValue()).toBe('liquidFlow');
    });
  });

  describe('template visibility: units', () => {
    UNIT_CASES.forEach(({ control, imperial, metric }) => {
      it(`shows imperial units for ${control}`, async () => {
        await setup();
        expect(units(control)).toEqual([imperial]);
      });

      it(`shows metric units for ${control}`, async () => {
        await setup({ settings: { unitsOfMeasure: 'Metric' } as Settings });
        expect(units(control)).toEqual([metric]);
      });
    });

    it('shows no units for other unit systems', async () => {
      await setup({ settings: { unitsOfMeasure: 'Other' } as Settings });
      UNIT_CASES.forEach(({ control }) => expect(units(control)).toEqual([]));
    });
  });

  describe('template visibility: validation messages', () => {
    it('shows no errors for valid values', async () => {
      await setup();
      ['avgSpecificHeat', 'density', 'liquidFlow', 'inletTemp', 'outletTemp', 'correctionFactor']
        .forEach(name => expect(errorTexts(name)).toEqual([]));
    });

    it('hides errors on invalid but pristine controls', async () => {
      await setup();
      component.coolingForm.controls.liquidFlow.setValue(-1);
      fixture.detectChanges();
      expect(errorTexts('liquidFlow')).toEqual([]);
    });

    const errorCases = [
      { control: 'avgSpecificHeat', value: null, errors: ['Value required.'] },
      { control: 'avgSpecificHeat', value: -1, errors: ['Value can\'t be less than 0.'] },
      { control: 'density', value: null, errors: ['Value required.'] },
      { control: 'density', value: -1, errors: ['Value can\'t be less than 0.'] },
      { control: 'liquidFlow', value: null, errors: ['Value required.'] },
      { control: 'liquidFlow', value: -1, errors: ['Value can\'t be less than 0.'] },
      { control: 'inletTemp', value: null, errors: ['Value required.'] },
      { control: 'outletTemp', value: null, errors: ['Value required.'] },
      { control: 'correctionFactor', value: null, errors: ['Value required.'] },
    ];
    errorCases.forEach(({ control, value, errors }) => {
      it(`shows ${errors[0]} for ${control} = ${value}`, async () => {
        await setup();
        setInvalid(control, value);
        expect(errorTexts(control)).toEqual(errors);
      });
    });
  });

  describe('template visibility: temperature warning', () => {
    it('hides the warning when inlet is below outlet', async () => {
      await setup();
      expect(warningTexts('inletTemp')).toEqual([]);
      expect(warningTexts('outletTemp')).toEqual([]);
    });

    it('shows the warning under both temperatures when inlet exceeds outlet', async () => {
      await setup({ baselineData: [makeLiquidLoss('Loss #1', { initialTemperature: 300 })] });
      fixture.detectChanges();
      const warning = 'Inlet temperature is greater than outlet temperature';
      expect(warningTexts('inletTemp')).toEqual([warning]);
      expect(warningTexts('outletTemp')).toEqual([warning]);
    });
  });

  describe('template visibility: results', () => {
    it('hides results when there is no loss result', async () => {
      await setup();
      expect(component.lossResult).toBeUndefined();
      expect(resultBlocks()).toEqual([]);
    });

    it('shows baseline loss values', async () => {
      await setup({ output: makeOutput([{ coolingLoss: 12.5, grossLoss: 25, energyUnit: 'MMBtu' }]) });
      expect(resultBlocks()).toEqual(['12.5 MMBtu/hr', '25 MMBtu/hr']);
    });

    it('shows dashes for zero loss values', async () => {
      await setup({ output: makeOutput([{ coolingLoss: 0, grossLoss: 0, energyUnit: 'MMBtu' }]) });
      expect(resultBlocks()).toEqual(['— —', '— —']);
    });

    it('shows the modification loss result for a modification form', async () => {
      await setup({
        isBaseline: false,
        modificationData: [makeLiquidLoss('Loss #1')],
        output: makeOutput([{ coolingLoss: 1, grossLoss: 1, energyUnit: 'MMBtu' }], [{ coolingLoss: 3, grossLoss: 0, energyUnit: 'MMBtu' }]),
      });
      expect(resultBlocks()).toEqual(['3 MMBtu/hr', '— —']);
    });

    it('updates when the service emits new output', async () => {
      await setup();
      coolingService.output.next(makeOutput([{ coolingLoss: 4, grossLoss: 8, energyUnit: 'MMBtu' }]));
      fixture.detectChanges();
      expect(resultBlocks()).toEqual(['4 MMBtu/hr', '8 MMBtu/hr']);
    });
  });

  describe('destroy', () => {
    it('stops reacting to service updates after destroy', async () => {
      await setup();
      const form = component.coolingForm;
      fixture.destroy();
      coolingService.resetData.next(true);
      coolingService.generateExample.next(true);
      coolingService.output.next(makeOutput([{ coolingLoss: 4 }]));
      expect(component.coolingForm).toBe(form);
      expect(component.lossResult).toBeUndefined();
    });
  });
});
