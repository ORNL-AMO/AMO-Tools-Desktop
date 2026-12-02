import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { OpeningFormComponent } from './opening-form.component';
import { OpeningService } from '../opening.service';
import { OpeningFormService } from '../opening-form.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../shared/models/settings';
import { OperatingHours } from '../../../../shared/models/operations';
import { OpeningLoss, OpeningLossOutput, OpeningLossResults } from '../../../../shared/models/phast/losses/openingLoss';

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

const IMPERIAL = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC = { unitsOfMeasure: 'Metric' } as Settings;
const RECTANGULAR = 'Rectangular (or Square)';

function makeLoss(overrides: Partial<OpeningLoss> = {}): OpeningLoss {
  return {
    name: 'Loss #1',
    numberOfOpenings: 1,
    openingType: 'Round',
    thickness: 9,
    lengthOfOpening: 12,
    heightOfOpening: 0,
    viewFactor: 0.5,
    insideTemperature: 1600,
    ambientTemperature: 75,
    percentTimeOpen: 20,
    emissivity: 0.95,
    energySourceType: 'Fuel',
    hoursPerYear: 8760,
    fuelCost: 3,
    availableHeat: 70,
    ...overrides,
  };
}

function makeOutput(baselineLosses: Array<OpeningLossResults> = [], modificationLosses: Array<OpeningLossResults> = []): OpeningLossOutput {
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
  loss?: Partial<OpeningLoss>;
  output?: OpeningLossOutput;
}

const ERROR_CASES: Array<{ field: string, value: number, message: string, loss?: Partial<OpeningLoss> }> = [
  { field: 'hoursPerYear', value: null, message: 'Value required.' },
  { field: 'hoursPerYear', value: 9000, message: "Value can't be greater than 8760." },
  { field: 'hoursPerYear', value: -1, message: "Value can't be less than 0." },
  { field: 'availableHeat', value: null, message: 'Value Required' },
  { field: 'availableHeat', value: 0, message: 'Value must be greater than than 0.' },
  { field: 'availableHeat', value: 101, message: "Value can't be greater than 100%" },
  { field: 'numberOfOpenings', value: null, message: 'Value required.' },
  { field: 'numberOfOpenings', value: -1, message: "Value can't be less than 0." },
  { field: 'wallThickness', value: null, message: 'Value required.' },
  { field: 'wallThickness', value: -1, message: "Value can't be less than 0." },
  { field: 'lengthOfOpening', value: null, message: 'Value required.' },
  { field: 'lengthOfOpening', value: 0, message: 'Value must be greater than 0.' },
  { field: 'heightOfOpening', value: null, message: 'Value required.', loss: { openingType: RECTANGULAR, heightOfOpening: 6 } },
  { field: 'heightOfOpening', value: 0, message: 'Value must be greater than 0.', loss: { openingType: RECTANGULAR, heightOfOpening: 6 } },
  { field: 'viewFactor', value: null, message: 'Value required.' },
  { field: 'viewFactor', value: -1, message: "Value can't be less than 0." },
  { field: 'insideTemp', value: null, message: 'Value required.' },
  { field: 'ambientTemp', value: null, message: 'Value required.' },
  { field: 'emissivity', value: null, message: 'Value required.' },
  { field: 'emissivity', value: 2, message: "Value can't be greater than 1." },
  { field: 'emissivity', value: -1, message: "Value can't be less than 0." },
  { field: 'percentTimeOpen', value: null, message: 'Value required.' },
  { field: 'percentTimeOpen', value: 101, message: "Value can't be greater than 100." },
  { field: 'percentTimeOpen', value: -1, message: "Value can't be less than 0." },
];

const UNIT_CASES: Array<{ field: string, imperial: string, metric: string, loss?: Partial<OpeningLoss> }> = [
  { field: 'wallThickness', imperial: 'in', metric: 'mm' },
  { field: 'lengthOfOpening', imperial: 'in', metric: 'mm' },
  { field: 'heightOfOpening', imperial: 'in', metric: 'mm', loss: { openingType: RECTANGULAR, heightOfOpening: 6 } },
  { field: 'insideTemp', imperial: '℉', metric: '℃' },
  { field: 'ambientTemp', imperial: '℉', metric: '℃' },
];

describe('OpeningFormComponent', () => {
  let component: OpeningFormComponent;
  let fixture: ComponentFixture<OpeningFormComponent>;
  let serviceSpy: jasmine.SpyObj<OpeningService>;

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
    const control = component.openingLossesForm.controls[field];
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  function createComponent(options: CreateOptions = {}): void {
    const isBaseline = options.isBaseline ?? true;
    const index = options.index ?? 0;
    const losses: Array<OpeningLoss> = [];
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

    fixture = TestBed.createComponent(OpeningFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isBaseline', isBaseline);
    fixture.componentRef.setInput('index', index);
    fixture.componentRef.setInput('inTreasureHunt', options.inTreasureHunt ?? false);
    fixture.componentRef.setInput('selected', options.selected ?? true);
    fixture.componentRef.setInput('settings', options.settings ?? IMPERIAL);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj<OpeningService>('OpeningService', [
      'getAnnualEnergyUnit', 'getViewFactorInput', 'getViewFactor', 'updateDataArray', 'removeLoss', 'getTreasureHuntFuelCost',
    ]);
    serviceSpy.baselineData = new BehaviorSubject<Array<OpeningLoss>>(undefined);
    serviceSpy.modificationData = new BehaviorSubject<Array<OpeningLoss>>(undefined);
    serviceSpy.output = new BehaviorSubject<OpeningLossOutput>(undefined);
    serviceSpy.resetData = new BehaviorSubject<boolean>(undefined);
    serviceSpy.generateExample = new BehaviorSubject<boolean>(undefined);
    serviceSpy.energySourceType = new BehaviorSubject<string>(undefined);
    serviceSpy.treasureHuntFuelCost = new BehaviorSubject<number>(undefined);
    serviceSpy.modalOpen = new BehaviorSubject<boolean>(false);
    serviceSpy.currentField = new BehaviorSubject<string>('default');
    serviceSpy.getAnnualEnergyUnit.and.callFake((type: string) => type == 'Electricity' ? 'kWh' : 'MMBtu');
    serviceSpy.getViewFactorInput.and.returnValue({ openingShape: 0, thickness: 9, diameter: 12 });
    serviceSpy.getViewFactor.and.returnValue(0.5);
    serviceSpy.getTreasureHuntFuelCost.and.returnValue(7);

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [OpeningFormComponent, SettingsLabelStubPipe, SigFigsStubPipe, BsModalStubDirective],
      providers: [
        OpeningFormService,
        ConvertUnitsService,
        { provide: OpeningService, useValue: serviceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('builds the form from the service loss at its index', () => {
      createComponent({ index: 1, loss: { name: 'Second', lengthOfOpening: 20 } });
      expect(component.openingLossesForm.controls.name.value).toBe('Second');
      expect(component.openingLossesForm.controls.lengthOfOpening.value).toBe(20);
      expect(component.idString).toBe('_baseline_1');
    });

    it('builds the modification form from modification data', () => {
      createComponent({ isBaseline: false, loss: { name: 'Mod' } });
      expect(component.openingLossesForm.controls.name.value).toBe('Mod');
      expect(component.idString).toBe('_modification_0');
    });

    it('sets the energy unit from the energy source', () => {
      createComponent({ loss: { energySourceType: 'Electricity' } });
      expect(serviceSpy.getAnnualEnergyUnit).toHaveBeenCalledWith('Electricity', IMPERIAL);
      expect(component.energyUnit).toBe('kWh');
    });

    it('sends the current loss to the service', () => {
      createComponent({ index: 1 });
      expect(serviceSpy.updateDataArray).toHaveBeenCalledWith(jasmine.objectContaining({ name: 'Loss #1' }), 1, true);
    });

    it('loads treasure hunt utility options only in treasure hunt', () => {
      createComponent();
      expect(component.treasureHuntUtilityOptions).toBeUndefined();
    });

    it('rebuilds the form when data is reset', () => {
      createComponent();
      serviceSpy.baselineData.next([makeLoss({ name: 'Reset' })]);
      serviceSpy.resetData.next(true);
      expect(component.openingLossesForm.controls.name.value).toBe('Reset');
    });
  });

  describe('energy source observers', () => {
    it('ignores shared energy source changes for the first baseline loss', () => {
      createComponent();
      serviceSpy.updateDataArray.calls.reset();
      serviceSpy.energySourceType.next('Steam');
      expect(component.openingLossesForm.controls.energySourceType.value).toBe('Fuel');
      expect(serviceSpy.updateDataArray).not.toHaveBeenCalled();
    });

    it('follows shared energy source changes for later losses', () => {
      createComponent({ index: 1 });
      serviceSpy.updateDataArray.calls.reset();
      serviceSpy.energySourceType.next('Steam');
      expect(component.openingLossesForm.controls.energySourceType.value).toBe('Steam');
      expect(serviceSpy.updateDataArray).toHaveBeenCalled();
    });

    it('follows treasure hunt fuel cost changes for the modification', () => {
      createComponent({ isBaseline: false, inTreasureHunt: true });
      serviceSpy.treasureHuntFuelCost.next(9);
      expect(component.openingLossesForm.controls.fuelCost.value).toBe(9);
    });

    it('shares the toggled energy source and updates the unit', () => {
      createComponent();
      component.setEnergySourceFromToggle('Electricity');
      fixture.detectChanges();
      expect(serviceSpy.energySourceType.getValue()).toBe('Electricity');
      expect(component.energyUnit).toBe('kWh');
      expect(component.defaultFlueGasModalEnergySource).toBe('Electricity');
    });

    it('sets the treasure hunt fuel cost when the energy source changes in treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
      component.openingLossesForm.controls.energySourceType.setValue('Steam');
      component.setEnergyData();
      expect(serviceSpy.getTreasureHuntFuelCost).toHaveBeenCalledWith('Steam', IMPERIAL);
      expect(component.openingLossesForm.controls.fuelCost.value).toBe(7);
      expect(serviceSpy.treasureHuntFuelCost.getValue()).toBe(7);
    });
  });

  describe('form state', () => {
    it('disables the form when not selected', () => {
      createComponent({ selected: false });
      expect(component.openingLossesForm.disabled).toBeTrue();
    });

    it('enables the form when it becomes selected', () => {
      createComponent({ selected: false });
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.openingLossesForm.enabled).toBeTrue();
    });

    it('locks the energy source for the treasure hunt modification', () => {
      createComponent({ isBaseline: false, inTreasureHunt: true });
      expect(component.openingLossesForm.controls.energySourceType.disabled).toBeTrue();
      expect(component.openingLossesForm.controls.numberOfOpenings.enabled).toBeTrue();
    });
  });

  describe('validator toggling', () => {
    it('requires a height for rectangular openings', () => {
      createComponent({ loss: { openingType: RECTANGULAR, heightOfOpening: 6 } });
      setControl('heightOfOpening', 0);
      component.calculate();
      expect(component.openingLossesForm.controls.heightOfOpening.invalid).toBeTrue();
    });

    it('clears the height requirement for round openings', () => {
      createComponent({ loss: { openingType: RECTANGULAR, heightOfOpening: 6 } });
      setControl('heightOfOpening', 0);
      component.openingLossesForm.controls.openingType.setValue('Round');
      component.calculate();
      expect(component.openingLossesForm.controls.heightOfOpening.valid).toBeTrue();
    });

    it('limits the ambient temperature to the inside temperature', () => {
      createComponent({ loss: { ambientTemperature: 2000 } });
      fixture.detectChanges();
      expect(getErrorTexts('ambientTemp')).toEqual(["Value can't be greater than Average Inside temperature (1600 ℉ )."]);
    });

    it('shows the metric unit in the ambient temperature limit', () => {
      createComponent({ settings: METRIC, loss: { ambientTemperature: 2000 } });
      fixture.detectChanges();
      expect(getErrorTexts('ambientTemp')).toEqual(["Value can't be greater than Average Inside temperature (1600 ℃ )."]);
    });
  });

  describe('loss name', () => {
    it('shows the name label and hides the name input by default', () => {
      createComponent({ loss: { name: 'Door' } });
      expect(normalize(query('label.group-label'))).toContain('Door');
      expect(getInput('name')).toBeNull();
    });

    it('shows the name input while editing', () => {
      createComponent();
      component.editLossName();
      fixture.detectChanges();
      expect(getInput('name')).not.toBeNull();
      expect(query('.fa-pencil')).toBeNull();
    });

    it('shows the name required error only when the name is empty and dirty', () => {
      createComponent();
      component.editLossName();
      fixture.detectChanges();
      expect(query('label.group-label .alert-danger')).toBeNull();
      setControl('name', '');
      expect(normalize(query('label.group-label .alert-danger'))).toBe('Please enter a loss name.');
    });

    it('hides the name input after editing is done', () => {
      createComponent();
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
      it(`is ${visible ? 'shown' : 'hidden'} for ${isBaseline ? 'baseline' : 'modification'} loss ${index}`, () => {
        createComponent({ isBaseline, index });
        expect(query('.add-loss') !== null).toBe(visible);
      });
    });

    it('removes the loss at its index', () => {
      createComponent({ index: 1 });
      component.removeLoss();
      expect(serviceSpy.removeLoss).toHaveBeenCalledWith(1);
    });
  });

  describe('shared energy section', () => {
    it('shows the energy section for the first loss', () => {
      createComponent();
      expect(getInput('hoursPerYear')).not.toBeNull();
      expect(getInput('fuelCost')).not.toBeNull();
      expect(getInput('availableHeat')).not.toBeNull();
    });

    it('hides the energy section for later losses', () => {
      createComponent({ index: 1 });
      expect(getInput('hoursPerYear')).toBeNull();
      expect(getInput('fuelCost')).toBeNull();
      expect(getInput('availableHeat')).toBeNull();
      expect(query('.toggle-btn')).toBeNull();
    });

    it('shows the energy source toggle and hides the select outside treasure hunt', () => {
      createComponent();
      expect(fixture.nativeElement.querySelectorAll('.toggle-btn').length).toBe(3);
      expect(getInput('energySourceType')).toBeNull();
    });

    it('shows the energy source select with utility options in treasure hunt', () => {
      createComponent({ inTreasureHunt: true });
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
      it(`labels cost and efficiency for ${type}`, () => {
        createComponent({ loss: { energySourceType: type } });
        expect(getLabelText('fuelCost')).toBe(costLabel);
        expect(getLabelText('availableHeat')).toBe(heatLabel + ' Calculate');
        const links = getFormGroup('availableHeat').querySelectorAll('#materialHelp');
        expect(links.length).toBe(1);
        expect(links[0].classList.contains('click-link')).toBe(linkEnabled);
        expect(links[0].classList.contains('disabled')).toBe(!linkEnabled);
      });
    });
  });

  describe('opening shape', () => {
    it('labels the length as a diameter and hides the height for round openings', () => {
      createComponent();
      expect(getLabelText('lengthOfOpening')).toBe('Diameter of Openings');
      expect(getInput('heightOfOpening')).toBeNull();
    });

    it('labels the length and shows the height for rectangular openings', () => {
      createComponent({ loss: { openingType: RECTANGULAR, heightOfOpening: 6 } });
      expect(getLabelText('lengthOfOpening')).toBe('Length of Openings');
      expect(getInput('heightOfOpening')).not.toBeNull();
    });
  });

  describe('field errors', () => {
    ERROR_CASES.forEach(({ field, value, message, loss }) => {
      it(`shows "${message}" for ${field} = ${value}`, () => {
        createComponent({ loss });
        expect(getErrorTexts(field)).toEqual([]);
        setControl(field, value);
        expect(getErrorTexts(field)).toEqual([message]);
      });
    });
  });

  describe('units', () => {
    UNIT_CASES.forEach(({ field, imperial, metric, loss }) => {
      it(`shows imperial units for ${field}`, () => {
        createComponent({ loss });
        expect(getUnitText(field)).toBe(imperial);
      });

      it(`shows metric units for ${field}`, () => {
        createComponent({ loss, settings: METRIC });
        expect(getUnitText(field)).toBe(metric);
      });
    });

    it('shows the total area in square feet for imperial', () => {
      createComponent();
      const area = Array.from(fixture.nativeElement.querySelectorAll('.form-group'))
        .find((el: Element) => normalize(el).startsWith('Total Opening Area')) as Element;
      expect(normalize(area)).toMatch(/ft 2$/);
    });

    it('shows the total area in square meters for metric', () => {
      createComponent({ settings: METRIC });
      const area = Array.from(fixture.nativeElement.querySelectorAll('.form-group'))
        .find((el: Element) => normalize(el).startsWith('Total Opening Area')) as Element;
      expect(normalize(area)).toMatch(/m 2$/);
    });
  });

  describe('view factor', () => {
    it('shows the calculate link when the view factor can be calculated', () => {
      createComponent();
      expect(getFormGroup('viewFactor').querySelector('a.click-link')).not.toBeNull();
    });

    it('hides the calculate link when the dimensions are invalid', () => {
      createComponent({ loss: { lengthOfOpening: 0 } });
      expect(component.canCalculateViewFactor).toBeFalse();
      expect(getFormGroup('viewFactor').querySelector('a.click-link')).toBeNull();
    });

    it('patches the calculated view factor', () => {
      createComponent();
      serviceSpy.getViewFactor.and.returnValue(0.61234);
      component.calculateViewFactor();
      expect(component.openingLossesForm.controls.viewFactor.value).toBe(0.612);
    });

    it('hides the view factor warning when the value matches the calculation', () => {
      createComponent();
      expect(getFormGroup('viewFactor').querySelector('.alert-warning')).toBeNull();
    });

    it('shows the view factor warning when the value differs from the calculation', () => {
      createComponent({ loss: { viewFactor: 0.8 } });
      expect(normalize(getFormGroup('viewFactor').querySelector('.alert-warning'))).toContain('different from the calculated View Factor (0.5)');
    });

    it('hides the view factor warning while the view factor is invalid', () => {
      createComponent({ loss: { viewFactor: 0.8 } });
      setControl('viewFactor', -1);
      component.checkWarnings();
      fixture.detectChanges();
      expect(component.calculateVFWarning).not.toBeNull();
      expect(getFormGroup('viewFactor').querySelector('.alert-warning')).toBeNull();
    });
  });

  describe('loss results', () => {
    it('hides the results without a loss result', () => {
      createComponent();
      expect(getResultTexts()).toEqual([]);
    });

    it('shows the loss values from the output', () => {
      createComponent({ output: makeOutput([{ openingLoss: 5, grossLoss: 7, energyUnit: 'MMBtu' }]) });
      expect(getResultTexts()).toEqual(['Opening Loss 5 MMBtu/hr', 'Gross Loss 7 MMBtu/hr']);
    });

    it('shows dashes for zero loss values', () => {
      createComponent({ output: makeOutput([{ openingLoss: 0, grossLoss: 0, energyUnit: 'MMBtu' }]) });
      expect(getResultTexts()).toEqual(['Opening Loss — —', 'Gross Loss — —']);
    });

    it('reads the modification result for the modification form', () => {
      createComponent({ isBaseline: false, output: makeOutput([], [{ openingLoss: 3, grossLoss: 4, energyUnit: 'MMBtu' }]) });
      expect(getResultTexts()).toEqual(['Opening Loss 3 MMBtu/hr', 'Gross Loss 4 MMBtu/hr']);
    });
  });

  describe('modals', () => {
    it('opens the flue gas modal', () => {
      createComponent();
      expect(query('app-flue-gas-modal')).toBeNull();
      component.initFlueGasModal();
      fixture.detectChanges();
      expect(query('app-flue-gas-modal')).not.toBeNull();
      expect(serviceSpy.modalOpen.getValue()).toBeTrue();
      expect((component.flueGasModal as unknown as BsModalStubDirective).show).toHaveBeenCalled();
    });

    it('applies the flue gas available heat and closes the modal', () => {
      createComponent();
      component.initFlueGasModal();
      component.hideFlueGasModal({ calculatedAvailableHeat: 55.56 } as any);
      fixture.detectChanges();
      expect(component.openingLossesForm.controls.availableHeat.value).toBe(55.6);
      expect(query('app-flue-gas-modal')).toBeNull();
      expect(serviceSpy.modalOpen.getValue()).toBeFalse();
    });

    it('opens the operating hours modal', () => {
      createComponent();
      expect(query('app-operating-hours-modal')).toBeNull();
      component.openOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
    });

    it('applies operating hours and closes the modal', () => {
      createComponent();
      component.openOperatingHoursModal();
      const hours = { hoursPerYear: 4000 } as OperatingHours;
      component.updateOperatingHours(hours);
      fixture.detectChanges();
      expect(component.openingLossesForm.controls.hoursPerYear.value).toBe(4000);
      expect(serviceSpy.operatingHours).toBe(hours);
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('closes the operating hours modal without changes', () => {
      createComponent();
      component.openOperatingHoursModal();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
      expect(component.openingLossesForm.controls.hoursPerYear.value).toBe(8760);
    });
  });

  describe('destroy', () => {
    it('stops following shared energy source changes after destroy', () => {
      createComponent({ isBaseline: false, inTreasureHunt: true });
      serviceSpy.updateDataArray.calls.reset();
      fixture.destroy();
      serviceSpy.energySourceType.next('Steam');
      serviceSpy.treasureHuntFuelCost.next(11);
      serviceSpy.resetData.next(true);
      expect(serviceSpy.updateDataArray).not.toHaveBeenCalled();
    });

    it('stops following output changes after destroy', () => {
      createComponent();
      fixture.destroy();
      serviceSpy.output.next(makeOutput([{ openingLoss: 5, grossLoss: 7 }]));
      expect(component.lossResult).toBeUndefined();
    });
  });
});
