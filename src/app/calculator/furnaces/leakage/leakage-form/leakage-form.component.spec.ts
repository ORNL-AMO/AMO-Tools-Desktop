import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { LeakageFormComponent } from './leakage-form.component';
import { LeakageService } from '../leakage.service';
import { LeakageFormService } from '../leakage-form.service';
import { Settings } from '../../../../shared/models/settings';
import { OperatingHours } from '../../../../shared/models/operations';
import { LeakageLoss, LeakageLossOutput, LeakageLossResults } from '../../../../shared/models/phast/losses/leakageLoss';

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
const TEMPERATURE_WARNING = "Ambient Temperature shouldn't be greater than Temperature of Leaking Gases";

function makeLoss(overrides: Partial<LeakageLoss> = {}): LeakageLoss {
  return {
    name: 'Loss #1',
    draftPressure: 0.1,
    openingArea: 3,
    leakageGasTemperature: 1600,
    ambientTemperature: 75,
    coefficient: 0.8052,
    specificGravity: 1,
    correctionFactor: 1,
    energySourceType: 'Fuel',
    hoursPerYear: 8760,
    fuelCost: 3,
    availableHeat: 70,
    ...overrides,
  };
}

function makeOutput(baselineLosses: Array<LeakageLossResults> = [], modificationLosses: Array<LeakageLossResults> = []): LeakageLossOutput {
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
  loss?: Partial<LeakageLoss>;
  output?: LeakageLossOutput;
}

const ERROR_CASES: Array<{ field: string, value: number, message: string }> = [
  { field: 'hoursPerYear', value: null, message: 'Value required.' },
  { field: 'hoursPerYear', value: 9000, message: "Value can't be greater than 8760." },
  { field: 'hoursPerYear', value: -1, message: "Value can't be less than 0." },
  { field: 'availableHeat', value: null, message: 'Value Required' },
  { field: 'availableHeat', value: 0, message: 'Value must be greater than than 0.' },
  { field: 'availableHeat', value: 101, message: "Value can't be greater than 100%" },
  { field: 'draftPressure', value: null, message: 'Value required.' },
  { field: 'openingArea', value: null, message: 'Value required.' },
  { field: 'openingArea', value: -1, message: "Value can't be less than 0." },
  { field: 'leakageGasTemperature', value: null, message: 'Value required.' },
  { field: 'specificGravity', value: null, message: 'Value required.' },
  { field: 'specificGravity', value: -1, message: "Value can't be less than 0." },
  { field: 'ambientTemperature', value: null, message: 'Value required.' },
];

const UNIT_CASES: Array<{ field: string, imperial: string, metric: string }> = [
  { field: 'draftPressure', imperial: 'in. H 2O', metric: 'Pa' },
  { field: 'openingArea', imperial: 'ft 2', metric: 'm 2' },
  { field: 'leakageGasTemperature', imperial: '℉', metric: '℃' },
  { field: 'ambientTemperature', imperial: '℉', metric: '℃' },
];

describe('LeakageFormComponent', () => {
  let component: LeakageFormComponent;
  let fixture: ComponentFixture<LeakageFormComponent>;
  let serviceSpy: jasmine.SpyObj<LeakageService>;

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

  function getWarningText(field: string): string | null {
    const warning = getFormGroup(field).querySelector('.alert-warning');
    return warning ? normalize(warning) : null;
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
    const control = component.leakageForm.controls[field];
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  function createComponent(options: CreateOptions = {}): void {
    const isBaseline = options.isBaseline ?? true;
    const index = options.index ?? 0;
    const losses: Array<LeakageLoss> = [];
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

    fixture = TestBed.createComponent(LeakageFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isBaseline', isBaseline);
    fixture.componentRef.setInput('index', index);
    fixture.componentRef.setInput('inTreasureHunt', options.inTreasureHunt ?? false);
    fixture.componentRef.setInput('selected', options.selected ?? true);
    fixture.componentRef.setInput('settings', options.settings ?? IMPERIAL);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj<LeakageService>('LeakageService', [
      'getAnnualEnergyUnit', 'updateDataArray', 'removeLoss', 'getTreasureHuntFuelCost',
    ]);
    serviceSpy.baselineData = new BehaviorSubject<Array<LeakageLoss>>(undefined);
    serviceSpy.modificationData = new BehaviorSubject<Array<LeakageLoss>>(undefined);
    serviceSpy.output = new BehaviorSubject<LeakageLossOutput>(undefined);
    serviceSpy.resetData = new BehaviorSubject<boolean>(undefined);
    serviceSpy.generateExample = new BehaviorSubject<boolean>(undefined);
    serviceSpy.energySourceType = new BehaviorSubject<string>(undefined);
    serviceSpy.treasureHuntFuelCost = new BehaviorSubject<number>(undefined);
    serviceSpy.modalOpen = new BehaviorSubject<boolean>(false);
    serviceSpy.currentField = new BehaviorSubject<string>('default');
    serviceSpy.getAnnualEnergyUnit.and.callFake((type: string) => type == 'Electricity' ? 'kWh' : 'MMBtu');
    serviceSpy.getTreasureHuntFuelCost.and.returnValue(7);

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [LeakageFormComponent, SettingsLabelStubPipe, SigFigsStubPipe, BsModalStubDirective],
      providers: [
        LeakageFormService,
        { provide: LeakageService, useValue: serviceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('builds the form from the service loss at its index', () => {
      createComponent({ index: 1, loss: { name: 'Second', openingArea: 8 } });
      expect(component.leakageForm.controls.name.value).toBe('Second');
      expect(component.leakageForm.controls.openingArea.value).toBe(8);
      expect(component.idString).toBe('_baseline_1');
    });

    it('builds the modification form from modification data', () => {
      createComponent({ isBaseline: false, loss: { name: 'Mod' } });
      expect(component.leakageForm.controls.name.value).toBe('Mod');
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

    it('rebuilds the form when data is reset', () => {
      createComponent();
      serviceSpy.baselineData.next([makeLoss({ name: 'Reset' })]);
      serviceSpy.resetData.next(true);
      expect(component.leakageForm.controls.name.value).toBe('Reset');
    });
  });

  describe('energy source observers', () => {
    it('ignores shared energy source changes for the first baseline loss', () => {
      createComponent();
      serviceSpy.updateDataArray.calls.reset();
      serviceSpy.energySourceType.next('Steam');
      expect(component.leakageForm.controls.energySourceType.value).toBe('Fuel');
      expect(serviceSpy.updateDataArray).not.toHaveBeenCalled();
    });

    it('follows shared energy source changes for later losses', () => {
      createComponent({ index: 1 });
      serviceSpy.updateDataArray.calls.reset();
      serviceSpy.energySourceType.next('Steam');
      expect(component.leakageForm.controls.energySourceType.value).toBe('Steam');
      expect(serviceSpy.updateDataArray).toHaveBeenCalled();
    });

    it('follows treasure hunt fuel cost changes for the modification', () => {
      createComponent({ isBaseline: false, inTreasureHunt: true });
      serviceSpy.treasureHuntFuelCost.next(9);
      expect(component.leakageForm.controls.fuelCost.value).toBe(9);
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
      component.leakageForm.controls.energySourceType.setValue('Steam');
      component.setEnergyData();
      expect(serviceSpy.getTreasureHuntFuelCost).toHaveBeenCalledWith('Steam', IMPERIAL);
      expect(component.leakageForm.controls.fuelCost.value).toBe(7);
      expect(serviceSpy.treasureHuntFuelCost.getValue()).toBe(7);
    });
  });

  describe('form state', () => {
    it('disables the form when not selected', () => {
      createComponent({ selected: false });
      expect(component.leakageForm.disabled).toBeTrue();
    });

    it('enables the form when it becomes selected', () => {
      createComponent({ selected: false });
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.leakageForm.enabled).toBeTrue();
    });

    it('locks the energy source for the treasure hunt modification', () => {
      createComponent({ isBaseline: false, inTreasureHunt: true });
      expect(component.leakageForm.controls.energySourceType.disabled).toBeTrue();
      expect(component.leakageForm.controls.openingArea.enabled).toBeTrue();
    });
  });

  describe('loss name', () => {
    it('shows the name label and hides the name input by default', () => {
      createComponent({ loss: { name: 'Door Gap' } });
      expect(normalize(query('label.group-label'))).toContain('Door Gap');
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

  describe('field errors', () => {
    ERROR_CASES.forEach(({ field, value, message }) => {
      it(`shows "${message}" for ${field} = ${value}`, () => {
        createComponent();
        expect(getErrorTexts(field)).toEqual([]);
        setControl(field, value);
        expect(getErrorTexts(field)).toEqual([message]);
      });
    });
  });

  describe('temperature warning', () => {
    it('hides the temperature warning when the leaking gas is hotter than ambient', () => {
      createComponent();
      expect(getWarningText('leakageGasTemperature')).toBeNull();
      expect(getWarningText('ambientTemperature')).toBeNull();
    });

    it('shows the temperature warning on both temperatures when ambient is hotter', () => {
      createComponent({ loss: { ambientTemperature: 2000 } });
      expect(getWarningText('leakageGasTemperature')).toBe(TEMPERATURE_WARNING);
      expect(getWarningText('ambientTemperature')).toBe(TEMPERATURE_WARNING);
    });

    it('clears the temperature warning after recalculating with valid temperatures', () => {
      createComponent({ loss: { ambientTemperature: 2000 } });
      setControl('ambientTemperature', 70);
      component.calculate();
      fixture.detectChanges();
      expect(getWarningText('ambientTemperature')).toBeNull();
    });
  });

  describe('units', () => {
    UNIT_CASES.forEach(({ field, imperial, metric }) => {
      it(`shows imperial units for ${field}`, () => {
        createComponent();
        expect(getUnitText(field)).toBe(imperial);
      });

      it(`shows metric units for ${field}`, () => {
        createComponent({ settings: METRIC });
        expect(getUnitText(field)).toBe(metric);
      });
    });
  });

  describe('loss results', () => {
    it('hides the results without a loss result', () => {
      createComponent();
      expect(getResultTexts()).toEqual([]);
    });

    it('shows the loss values from the output', () => {
      createComponent({ output: makeOutput([{ leakageLoss: 5, grossLoss: 7, energyUnit: 'MMBtu' }]) });
      expect(getResultTexts()).toEqual(['Leakage Loss 5 MMBtu/hr', 'Gross Loss 7 MMBtu/hr']);
    });

    it('shows dashes for zero loss values', () => {
      createComponent({ output: makeOutput([{ leakageLoss: 0, grossLoss: 0, energyUnit: 'MMBtu' }]) });
      expect(getResultTexts()).toEqual(['Leakage Loss — —', 'Gross Loss — —']);
    });

    it('reads the modification result for the modification form', () => {
      createComponent({ isBaseline: false, output: makeOutput([], [{ leakageLoss: 3, grossLoss: 4, energyUnit: 'MMBtu' }]) });
      expect(getResultTexts()).toEqual(['Leakage Loss 3 MMBtu/hr', 'Gross Loss 4 MMBtu/hr']);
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
      expect(component.leakageForm.controls.availableHeat.value).toBe(55.6);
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
      expect(component.leakageForm.controls.hoursPerYear.value).toBe(4000);
      expect(serviceSpy.operatingHours).toBe(hours);
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('closes the operating hours modal without changes', () => {
      createComponent();
      component.openOperatingHoursModal();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
      expect(component.leakageForm.controls.hoursPerYear.value).toBe(8760);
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
      serviceSpy.output.next(makeOutput([{ leakageLoss: 5, grossLoss: 7 }]));
      expect(component.lossResult).toBeUndefined();
    });
  });
});
