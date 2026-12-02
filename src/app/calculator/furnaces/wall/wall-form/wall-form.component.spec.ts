import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject, of } from 'rxjs';
import { WallFormComponent } from './wall-form.component';
import { WallService } from '../wall.service';
import { WallFormService } from '../wall-form.service';
import { WallLossesSurfaceDbService } from '../../../../indexedDb/wall-losses-surface-db.service';
import { Settings } from '../../../../shared/models/settings';
import { OperatingHours } from '../../../../shared/models/operations';
import { WallLossesSurface } from '../../../../shared/models/materials';
import { WallLoss, WallLossOutput, WallLossResult } from '../../../../shared/models/phast/losses/wallLoss';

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

// Stands in for ngx-bootstrap's ModalDirective so `#surfaceModal="bs-modal"` and `#flueGasModal="bs-modal"` resolve.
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

const SURFACES: Array<WallLossesSurface> = [
  { id: 1, surface: 'Horizontal cylinders', conditionFactor: 1.016 },
  { id: 3, surface: 'Vertical plates', conditionFactor: 1.394 },
];

function makeLoss(overrides: Partial<WallLoss> = {}): WallLoss {
  return {
    name: 'Loss #1',
    surfaceArea: 500,
    ambientTemperature: 75,
    surfaceTemperature: 225,
    windVelocity: 5,
    surfaceEmissivity: 0.9,
    surfaceShape: 3,
    conditionFactor: 1.394,
    correctionFactor: 1,
    energySourceType: 'Fuel',
    hoursPerYear: 8760,
    fuelCost: 3,
    availableHeat: 70,
    ...overrides,
  };
}

function makeOutput(baselineLosses: Array<WallLossResult> = [], modificationLosses: Array<WallLossResult> = []): WallLossOutput {
  return {
    baseline: { totalFuelUse: 0, grossLoss: 0, totalFuelCost: 0, losses: baselineLosses },
    modification: { totalFuelUse: 0, grossLoss: 0, totalFuelCost: 0, losses: modificationLosses },
    fuelSavings: 0,
    costSavings: 0,
  };
}

interface CreateOptions {
  isBaseline?: boolean;
  index?: number;
  inTreasureHunt?: boolean;
  selected?: boolean;
  settings?: Settings;
  loss?: Partial<WallLoss>;
  output?: WallLossOutput;
}

const ERROR_CASES: Array<{ field: string, value: number, message: string }> = [
  { field: 'hoursPerYear', value: null, message: 'Value required.' },
  { field: 'hoursPerYear', value: 9000, message: "Value can't be greater than 8760." },
  { field: 'hoursPerYear', value: -1, message: "Value can't be less than 0." },
  { field: 'availableHeat', value: null, message: 'Value Required' },
  { field: 'availableHeat', value: 0, message: 'Value must be greater than than 0.' },
  { field: 'availableHeat', value: 101, message: "Value can't be greater than 100%" },
  { field: 'avgSurfaceTemp', value: null, message: 'Value Required' },
  { field: 'ambientTemp', value: null, message: 'Value required.' },
  { field: 'windVelocity', value: null, message: 'Value Required' },
  { field: 'windVelocity', value: -1, message: "Value can't be less than 0 mph ." },
  { field: 'surfaceEmissivity', value: null, message: 'Value Required' },
  { field: 'surfaceEmissivity', value: -1, message: "Value can't be less than 0." },
  { field: 'surfaceEmissivity', value: 2, message: "Value can't be greater than 1." },
  { field: 'surfaceArea', value: null, message: 'Value Required' },
  { field: 'surfaceArea', value: -1, message: "Value can't be less than 0 ft2 ." },
];

const UNIT_CASES: Array<{ field: string, imperial: string, metric: string }> = [
  { field: 'avgSurfaceTemp', imperial: '℉', metric: '℃' },
  { field: 'ambientTemp', imperial: '℉', metric: '℃' },
  { field: 'windVelocity', imperial: 'mph', metric: 'km/hr' },
  { field: 'surfaceArea', imperial: 'ft2', metric: 'm2' },
];

describe('WallFormComponent', () => {
  let component: WallFormComponent;
  let fixture: ComponentFixture<WallFormComponent>;
  let serviceSpy: jasmine.SpyObj<WallService>;
  let wallDbServiceSpy: jasmine.SpyObj<WallLossesSurfaceDbService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function normalize(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function getInput(field: string): HTMLInputElement | null {
    return fixture.nativeElement.querySelector(`[formControlName="${field}"]`);
  }

  function getFormGroup(field: string): HTMLElement {
    return getInput(field).closest('.form-group') as HTMLElement;
  }

  function getErrorTexts(field: string): Array<string> {
    const alert = getFormGroup(field).querySelector('.alert-danger');
    if (!alert) {
      return [];
    }
    return Array.from(alert.children).map(normalize);
  }

  function getCorrectionFactorErrorTexts(): Array<string> {
    const sibling = getFormGroup('correctionFactor').nextElementSibling;
    if (!sibling || !sibling.classList.contains('alert-danger')) {
      return [];
    }
    return Array.from(sibling.children).map(normalize);
  }

  function getUnitText(field: string): string {
    return Array.from(getFormGroup(field).querySelectorAll('.input-group-addon.units')).map(normalize).join('|');
  }

  function getLabelText(field: string): string {
    return normalize(getFormGroup(field).querySelector('label'));
  }

  function getResultTexts(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.form-group.m-0'))
      .map((el: Element) => normalize(el));
  }

  function setControl(field: string, value: number | string): void {
    const control = component.wallLossesForm.controls[field];
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  async function createComponent(options: CreateOptions = {}): Promise<void> {
    const isBaseline = options.isBaseline ?? true;
    const index = options.index ?? 0;
    const losses: Array<WallLoss> = [];
    for (let i = 0; i <= index; i++) {
      losses.push(makeLoss(i === index ? options.loss : {}));
    }
    if (isBaseline) {
      serviceSpy.baselineData.next(losses);
    } else {
      serviceSpy.baselineData.next(losses.map(() => makeLoss()));
      serviceSpy.modificationData.next(losses);
    }
    serviceSpy.output.next(options.output ?? makeOutput());

    fixture = TestBed.createComponent(WallFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isBaseline', isBaseline);
    fixture.componentRef.setInput('index', index);
    fixture.componentRef.setInput('inTreasureHunt', options.inTreasureHunt ?? false);
    fixture.componentRef.setInput('selected', options.selected ?? true);
    fixture.componentRef.setInput('settings', options.settings ?? IMPERIAL);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj<WallService>('WallService', [
      'getAnnualEnergyUnit', 'updateDataArray', 'removeLoss', 'getTreasureHuntFuelCost',
    ]);
    serviceSpy.baselineData = new BehaviorSubject<Array<WallLoss>>(undefined);
    serviceSpy.modificationData = new BehaviorSubject<Array<WallLoss>>(undefined);
    serviceSpy.output = new BehaviorSubject<WallLossOutput>(undefined);
    serviceSpy.resetData = new BehaviorSubject<boolean>(undefined);
    serviceSpy.generateExample = new BehaviorSubject<boolean>(undefined);
    serviceSpy.energySourceType = new BehaviorSubject<string>(undefined);
    serviceSpy.treasureHuntFuelCost = new BehaviorSubject<number>(undefined);
    serviceSpy.modalOpen = new BehaviorSubject<boolean>(false);
    serviceSpy.currentField = new BehaviorSubject<string>('default');
    serviceSpy.getAnnualEnergyUnit.and.callFake((type: string) => type == 'Electricity' ? 'kWh' : 'MMBtu');
    serviceSpy.getTreasureHuntFuelCost.and.returnValue(7);

    wallDbServiceSpy = jasmine.createSpyObj<WallLossesSurfaceDbService>('WallLossesSurfaceDbService', ['getAllWithObservable', 'getByIdWithObservable']);
    wallDbServiceSpy.getAllWithObservable.and.returnValue(of(SURFACES));
    wallDbServiceSpy.getByIdWithObservable.and.callFake((id: number) => of(SURFACES.find(surface => surface.id === id)));

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [WallFormComponent, SettingsLabelStubPipe, SigFigsStubPipe, BsModalStubDirective],
      providers: [
        WallFormService,
        { provide: WallService, useValue: serviceSpy },
        { provide: WallLossesSurfaceDbService, useValue: wallDbServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('builds the form from the service loss at its index', async () => {
      await createComponent({ index: 1, loss: { name: 'Second', surfaceArea: 800 } });
      expect(component.wallLossesForm.controls.name.value).toBe('Second');
      expect(component.wallLossesForm.controls.surfaceArea.value).toBe(800);
      expect(component.idString).toBe('_baseline_1');
    });

    it('builds the modification form from modification data', async () => {
      await createComponent({ isBaseline: false, loss: { name: 'Mod' } });
      expect(component.wallLossesForm.controls.name.value).toBe('Mod');
      expect(component.idString).toBe('_modification_0');
    });

    it('sets the energy unit from the energy source', async () => {
      await createComponent({ loss: { energySourceType: 'Electricity' } });
      expect(serviceSpy.getAnnualEnergyUnit).toHaveBeenCalledWith('Electricity', IMPERIAL);
      expect(component.energyUnit).toBe('kWh');
    });

    it('sends the current loss to the service', async () => {
      await createComponent({ index: 1 });
      expect(serviceSpy.updateDataArray).toHaveBeenCalledWith(jasmine.objectContaining({ name: 'Loss #1' }), 1, true);
    });

    it('loads the surface options', async () => {
      await createComponent();
      const options = Array.from(getInput('surfaceShape').querySelectorAll('option')).map(normalize);
      expect(options).toEqual(['Horizontal cylinders', 'Vertical plates']);
    });

    it('rebuilds the form when data is reset', async () => {
      await createComponent();
      serviceSpy.baselineData.next([makeLoss({ name: 'Reset' })]);
      serviceSpy.resetData.next(true);
      expect(component.wallLossesForm.controls.name.value).toBe('Reset');
    });
  });

  describe('energy source observers', () => {
    it('ignores shared energy source changes for the first baseline loss', async () => {
      await createComponent();
      serviceSpy.updateDataArray.calls.reset();
      serviceSpy.energySourceType.next('Steam');
      expect(component.wallLossesForm.controls.energySourceType.value).toBe('Fuel');
      expect(serviceSpy.updateDataArray).not.toHaveBeenCalled();
    });

    it('follows shared energy source changes for later losses', async () => {
      await createComponent({ index: 1 });
      serviceSpy.updateDataArray.calls.reset();
      serviceSpy.energySourceType.next('Steam');
      expect(component.wallLossesForm.controls.energySourceType.value).toBe('Steam');
      expect(serviceSpy.updateDataArray).toHaveBeenCalled();
    });

    it('follows treasure hunt fuel cost changes for the modification', async () => {
      await createComponent({ isBaseline: false, inTreasureHunt: true });
      serviceSpy.treasureHuntFuelCost.next(9);
      expect(component.wallLossesForm.controls.fuelCost.value).toBe(9);
    });

    it('shares the toggled energy source and updates the unit', async () => {
      await createComponent();
      component.setEnergySourceFromToggle('Electricity');
      fixture.detectChanges();
      expect(serviceSpy.energySourceType.getValue()).toBe('Electricity');
      expect(component.energyUnit).toBe('kWh');
      expect(component.defaultFlueGasModalEnergySource).toBe('Electricity');
    });

    it('sets the treasure hunt fuel cost when the energy source changes in treasure hunt', async () => {
      await createComponent({ inTreasureHunt: true });
      component.wallLossesForm.controls.energySourceType.setValue('Steam');
      component.setEnergyData();
      expect(serviceSpy.getTreasureHuntFuelCost).toHaveBeenCalledWith('Steam', IMPERIAL);
      expect(component.wallLossesForm.controls.fuelCost.value).toBe(7);
      expect(serviceSpy.treasureHuntFuelCost.getValue()).toBe(7);
    });
  });

  describe('form state', () => {
    it('disables the form when not selected', async () => {
      await createComponent({ selected: false });
      expect(component.wallLossesForm.disabled).toBeTrue();
    });

    it('enables the form when it becomes selected', async () => {
      await createComponent({ selected: false });
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(component.wallLossesForm.enabled).toBeTrue();
    });

    it('locks the energy source for the treasure hunt modification', async () => {
      await createComponent({ isBaseline: false, inTreasureHunt: true });
      expect(component.wallLossesForm.controls.energySourceType.disabled).toBeTrue();
      expect(component.wallLossesForm.controls.surfaceArea.enabled).toBeTrue();
    });
  });

  describe('validator toggling', () => {
    it('requires the surface temperature to be at least the ambient temperature', async () => {
      await createComponent({ loss: { surfaceTemperature: 50 } });
      expect(getErrorTexts('avgSurfaceTemp')).toEqual(["Value can't be less than Ambient Temperature 75 ℉."]);
    });

    it('shows the metric unit in the surface temperature limit', async () => {
      await createComponent({ settings: METRIC, loss: { surfaceTemperature: 50 } });
      expect(getErrorTexts('avgSurfaceTemp')).toEqual(["Value can't be less than Ambient Temperature 75 ℃."]);
    });

    it('clears the surface temperature error once it is above ambient', async () => {
      await createComponent({ loss: { surfaceTemperature: 50 } });
      setControl('avgSurfaceTemp', 100);
      component.calculate();
      fixture.detectChanges();
      expect(getErrorTexts('avgSurfaceTemp')).toEqual([]);
    });
  });

  describe('loss name', () => {
    it('shows the name label and hides the name input by default', async () => {
      await createComponent({ loss: { name: 'Roof' } });
      expect(normalize(query('label.group-label'))).toContain('Roof');
      expect(getInput('name')).toBeNull();
    });

    it('shows the name input while editing', async () => {
      await createComponent();
      component.editLossName();
      fixture.detectChanges();
      expect(getInput('name')).not.toBeNull();
      expect(query('.fa-pencil')).toBeNull();
    });

    it('shows the name required error only when the name is empty and dirty', async () => {
      await createComponent();
      component.editLossName();
      fixture.detectChanges();
      expect(query('label.group-label .alert-danger')).toBeNull();
      setControl('name', '');
      expect(normalize(query('label.group-label .alert-danger'))).toBe('Please enter a loss name.');
    });

    it('hides the name input after editing is done', async () => {
      await createComponent();
      component.editLossName();
      component.doneEditingName();
      fixture.detectChanges();
      expect(getInput('name')).toBeNull();
    });
  });

  describe('remove loss link', () => {
    const CASES: Array<{ isBaseline: boolean, index: number, visible: boolean }> = [
      { isBaseline: true, index: 0, visible: false },
      { isBaseline: true, index: 1, visible: true },
      { isBaseline: false, index: 1, visible: false },
    ];
    CASES.forEach(({ isBaseline, index, visible }) => {
      it(`is ${visible ? 'shown' : 'hidden'} for ${isBaseline ? 'baseline' : 'modification'} loss ${index}`, async () => {
        await createComponent({ isBaseline, index });
        expect(query('.add-loss') !== null).toBe(visible);
      });
    });

    it('removes the loss at its index', async () => {
      await createComponent({ index: 1 });
      component.removeLoss();
      expect(serviceSpy.removeLoss).toHaveBeenCalledWith(1);
    });
  });

  describe('shared energy section', () => {
    it('shows the energy section for the first loss', async () => {
      await createComponent();
      expect(getInput('hoursPerYear')).not.toBeNull();
      expect(getInput('fuelCost')).not.toBeNull();
      expect(getInput('availableHeat')).not.toBeNull();
    });

    it('hides the energy section for later losses', async () => {
      await createComponent({ index: 1 });
      expect(getInput('hoursPerYear')).toBeNull();
      expect(getInput('fuelCost')).toBeNull();
      expect(getInput('availableHeat')).toBeNull();
      expect(query('.toggle-btn')).toBeNull();
    });

    it('shows the energy source toggle and hides the select outside treasure hunt', async () => {
      await createComponent();
      expect(fixture.nativeElement.querySelectorAll('.toggle-btn').length).toBe(3);
      expect(getInput('energySourceType')).toBeNull();
    });

    it('shows the energy source select with utility options in treasure hunt', async () => {
      await createComponent({ inTreasureHunt: true });
      expect(query('.toggle-btn')).toBeNull();
      const options = Array.from(getInput('energySourceType').querySelectorAll('option')).map(normalize);
      expect(options).toEqual(['Natural Gas', 'Other Fuel', 'Electricity', 'Steam']);
    });

    const LABEL_CASES: Array<{ type: string, costLabel: string, heatLabel: string, linkEnabled: boolean }> = [
      { type: 'Fuel', costLabel: 'Fuel Cost', heatLabel: 'Available Heat', linkEnabled: true },
      { type: 'Steam', costLabel: 'Fuel Cost', heatLabel: 'Boiler Efficiency', linkEnabled: true },
      { type: 'Electricity', costLabel: 'Energy Cost', heatLabel: 'System Efficiency', linkEnabled: false },
    ];
    LABEL_CASES.forEach(({ type, costLabel, heatLabel, linkEnabled }) => {
      it(`labels cost and efficiency for ${type}`, async () => {
        await createComponent({ loss: { energySourceType: type } });
        expect(getLabelText('fuelCost')).toBe(costLabel);
        expect(getLabelText('availableHeat')).toBe(heatLabel + ' Calculate');
        const links = getFormGroup('availableHeat').querySelectorAll('#materialHelp');
        expect(links.length).toBe(1);
        expect(links[0].classList.contains('click-link')).toBe(linkEnabled);
        expect(links[0].classList.contains('disabled')).toBe(!linkEnabled);
      });
    });
  });

  describe('field errors', () => {
    ERROR_CASES.forEach(({ field, value, message }) => {
      it(`shows "${message}" for ${field} = ${value}`, async () => {
        await createComponent();
        expect(getErrorTexts(field)).toEqual([]);
        setControl(field, value);
        expect(getErrorTexts(field)).toEqual([message]);
      });
    });

    it('shows the metric unit in the wind velocity minimum', async () => {
      await createComponent({ settings: METRIC });
      setControl('windVelocity', -1);
      expect(getErrorTexts('windVelocity')).toEqual(["Value can't be less than 0 km/hr ."]);
    });

    it('shows the metric unit in the surface area minimum', async () => {
      await createComponent({ settings: METRIC });
      setControl('surfaceArea', -1);
      expect(getErrorTexts('surfaceArea')).toEqual(["Value can't be less than 0 m2 ."]);
    });

    it('shows the correction factor required error', async () => {
      await createComponent();
      expect(getCorrectionFactorErrorTexts()).toEqual([]);
      setControl('correctionFactor', null);
      expect(getCorrectionFactorErrorTexts()).toEqual(['Value required.']);
    });
  });

  describe('units', () => {
    UNIT_CASES.forEach(({ field, imperial, metric }) => {
      it(`shows imperial units for ${field}`, async () => {
        await createComponent();
        expect(getUnitText(field)).toBe(imperial);
      });

      it(`shows metric units for ${field}`, async () => {
        await createComponent({ settings: METRIC });
        expect(getUnitText(field)).toBe(metric);
      });
    });
  });

  describe('surface shape', () => {
    it('sets the condition factor from the selected surface', async () => {
      await createComponent();
      component.wallLossesForm.controls.surfaceShape.setValue(1);
      await component.setConditionFactor();
      expect(wallDbServiceSpy.getByIdWithObservable).toHaveBeenCalledWith(1);
      expect(component.wallLossesForm.controls.conditionFactor.value).toBe(1.016);
    });

    it('opens the surface modal', async () => {
      await createComponent();
      expect(query('app-wall-losses-surface')).toBeNull();
      component.showSurfaceShapeModal();
      fixture.detectChanges();
      expect(query('app-wall-losses-surface')).not.toBeNull();
      expect(serviceSpy.modalOpen.getValue()).toBeTrue();
      expect((component.surfaceModal as unknown as BsModalStubDirective).show).toHaveBeenCalled();
    });

    it('applies a new surface and closes the modal', async () => {
      await createComponent();
      component.showSurfaceShapeModal();
      await component.hideSurfaceShapeModal({ id: 9, surface: 'Custom', conditionFactor: 1.23456 });
      fixture.detectChanges();
      expect(component.wallLossesForm.controls.surfaceShape.value).toBe(9);
      expect(component.wallLossesForm.controls.conditionFactor.value).toBe(1.2346);
      expect(query('app-wall-losses-surface')).toBeNull();
      expect(serviceSpy.modalOpen.getValue()).toBeFalse();
    });
  });

  describe('loss results', () => {
    it('hides the results without a loss result', async () => {
      await createComponent();
      expect(getResultTexts()).toEqual([]);
    });

    it('shows the loss values from the output', async () => {
      await createComponent({ output: makeOutput([{ wallLoss: 5, grossLoss: 7, energyUnit: 'MMBtu' }]) });
      expect(getResultTexts()).toEqual(['Wall Loss 5 MMBtu/hr', 'Gross Loss 7 MMBtu/hr']);
    });

    it('shows dashes for zero loss values', async () => {
      await createComponent({ output: makeOutput([{ wallLoss: 0, grossLoss: 0, energyUnit: 'MMBtu' }]) });
      expect(getResultTexts()).toEqual(['Wall Loss — —', 'Gross Loss — —']);
    });

    it('reads the modification result for the modification form', async () => {
      await createComponent({ isBaseline: false, output: makeOutput([], [{ wallLoss: 3, grossLoss: 4, energyUnit: 'MMBtu' }]) });
      expect(getResultTexts()).toEqual(['Wall Loss 3 MMBtu/hr', 'Gross Loss 4 MMBtu/hr']);
    });
  });

  describe('modals', () => {
    it('opens the flue gas modal', async () => {
      await createComponent();
      expect(query('app-flue-gas-modal')).toBeNull();
      component.initFlueGasModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-modal')).not.toBeNull();
      expect(serviceSpy.modalOpen.getValue()).toBeTrue();
      expect((component.flueGasModal as unknown as BsModalStubDirective).show).toHaveBeenCalled();
    });

    it('applies the flue gas available heat and closes the modal', async () => {
      await createComponent();
      component.initFlueGasModal();
      component.hideFlueGasModal({ calculatedAvailableHeat: 55.56 } as any);
      fixture.detectChanges();
      expect(component.wallLossesForm.controls.availableHeat.value).toBe(55.6);
      expect(query('app-flue-gas-modal')).toBeNull();
      expect(serviceSpy.modalOpen.getValue()).toBeFalse();
    });

    it('opens the operating hours modal', async () => {
      await createComponent();
      expect(query('app-operating-hours-modal')).toBeNull();
      component.openOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
    });

    it('applies operating hours and closes the modal', async () => {
      await createComponent();
      component.openOperatingHoursModal();
      const hours = { hoursPerYear: 4000 } as OperatingHours;
      component.updateOperatingHours(hours);
      fixture.detectChanges();
      expect(component.wallLossesForm.controls.hoursPerYear.value).toBe(4000);
      expect(serviceSpy.operatingHours).toBe(hours);
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('closes the operating hours modal without changes', async () => {
      await createComponent();
      component.openOperatingHoursModal();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
      expect(component.wallLossesForm.controls.hoursPerYear.value).toBe(8760);
    });
  });

  describe('destroy', () => {
    it('stops following shared energy source changes after destroy', async () => {
      await createComponent({ isBaseline: false, inTreasureHunt: true });
      serviceSpy.updateDataArray.calls.reset();
      fixture.destroy();
      serviceSpy.energySourceType.next('Steam');
      serviceSpy.treasureHuntFuelCost.next(11);
      serviceSpy.resetData.next(true);
      await Promise.resolve();
      expect(serviceSpy.updateDataArray).not.toHaveBeenCalled();
    });

    it('stops following output changes after destroy', async () => {
      await createComponent();
      fixture.destroy();
      serviceSpy.output.next(makeOutput([{ wallLoss: 5, grossLoss: 7 }]));
      expect(component.lossResult).toBeUndefined();
    });
  });
});
