import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject, of } from 'rxjs';
import { FixtureFormComponent } from './fixture-form.component';
import { FixtureService } from '../fixture.service';
import { FixtureFormService } from '../fixture-form.service';
import { SolidLoadMaterialDbService } from '../../../../indexedDb/solid-load-material-db.service';
import { ConvertUnitsService } from '../../../../shared/convert-units/convert-units.service';
import { SharedPipesModule } from '../../../../shared/shared-pipes/shared-pipes.module';
import { FixtureLoss, FixtureLossOutput, FixtureLossResults } from '../../../../shared/models/phast/losses/fixtureLoss';
import { SolidLoadChargeMaterial } from '../../../../shared/models/materials';
import { Settings } from '../../../../shared/models/settings';
import { FlueGasModalData } from '../../../../shared/models/phast/heatCascading';

// Stands in for ngx-bootstrap's ModalDirective so the template's `#materialModal="bs-modal"` and
// `#flueGasModal="bs-modal"` exports resolve without pulling in the real modal loader.
@Directive({
  selector: '[bsModal]',
  exportAs: 'bs-modal',
  standalone: false,
})
class BsModalStubDirective {
  show = jasmine.createSpy('show');
  hide = jasmine.createSpy('hide');
}

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

const MATERIALS: Array<SolidLoadChargeMaterial> = [
  { id: 1, substance: 'Carbon Steel', specificHeatSolid: 0.12, latentHeat: 0, meltingPoint: 0, specificHeatLiquid: 0 },
  { id: 13, substance: 'Aluminum', specificHeatSolid: 0.2, latentHeat: 0, meltingPoint: 0, specificHeatLiquid: 0 },
];

const ENERGY_UNITS: { [energySourceType: string]: string } = { Fuel: 'MMBtu', Electricity: 'kWh', Steam: 'MMBtu' };

function makeLoss(overrides: Partial<FixtureLoss> = {}): FixtureLoss {
  return {
    specificHeat: 0.12,
    feedRate: 1000,
    initialTemperature: 60,
    finalTemperature: 500,
    correctionFactor: 1,
    materialName: 1,
    name: 'Loss #1',
    energySourceType: 'Fuel',
    fuelCost: 3.99,
    hoursPerYear: 8760,
    availableHeat: 100,
    specificHeatLiquid: undefined,
    meltingPoint: undefined,
    latentHeat: undefined,
    ...overrides,
  };
}

function makeOutput(baselineLosses: Array<FixtureLossResults> = [], modificationLosses: Array<FixtureLossResults> = []): FixtureLossOutput {
  return {
    baseline: { totalFuelUse: 0, grossLoss: 0, totalFuelCost: 0, losses: baselineLosses },
    modification: { totalFuelUse: 0, grossLoss: 0, totalFuelCost: 0, losses: modificationLosses },
    fuelSavings: 0,
    costSavings: 0,
  };
}

type FixtureServiceMock = jasmine.SpyObj<FixtureService> & {
  baselineData: BehaviorSubject<Array<FixtureLoss>>,
  modificationData: BehaviorSubject<Array<FixtureLoss>>,
  output: BehaviorSubject<FixtureLossOutput>,
  currentField: BehaviorSubject<string>,
  resetData: BehaviorSubject<boolean>,
  generateExample: BehaviorSubject<boolean>,
  energySourceType: BehaviorSubject<string>,
  modalOpen: BehaviorSubject<boolean>,
};

function makeFixtureServiceMock(): FixtureServiceMock {
  const mock = jasmine.createSpyObj<FixtureService>('FixtureService',
    ['getAnnualEnergyUnit', 'updateDataArray', 'removeLoss']) as FixtureServiceMock;
  mock.baselineData = new BehaviorSubject<Array<FixtureLoss>>([makeLoss(), makeLoss({ name: 'Loss #2' })]);
  mock.modificationData = new BehaviorSubject<Array<FixtureLoss>>([makeLoss({ name: 'Mod Loss #1' })]);
  mock.output = new BehaviorSubject<FixtureLossOutput>(makeOutput());
  mock.currentField = new BehaviorSubject<string>('default');
  mock.resetData = new BehaviorSubject<boolean>(undefined);
  mock.generateExample = new BehaviorSubject<boolean>(undefined);
  mock.energySourceType = new BehaviorSubject<string>('Fuel');
  mock.modalOpen = new BehaviorSubject<boolean>(false);
  mock.operatingHours = { hoursPerYear: 8760 };
  mock.getAnnualEnergyUnit.and.callFake((energySourceType: string) => ENERGY_UNITS[energySourceType]);
  return mock;
}

type ErrorCase = [controlName: string, value: number | null, expectedMessage: string];

// Messages compared with whitespace removed, since several span lines in the template.
const ERROR_CASES: Array<ErrorCase> = [
  ['hoursPerYear', null, 'Valuerequired.'],
  ['hoursPerYear', 9000, "Valuecan'tbegreaterthan8760."],
  ['hoursPerYear', -1, "Valuecan'tbelessthan0."],
  ['availableHeat', null, 'ValueRequired'],
  ['availableHeat', 0, 'Valuemustbegreaterthanthan0.'],
  ['availableHeat', 150, "Valuecan'tbegreaterthan100%"],
  ['specificHeat', null, 'ValueRequired'],
  ['specificHeat', -1, "Valuecan'tbelessthan0."],
  ['feedRate', null, 'ValueRequired'],
  ['feedRate', 0, 'Valuemustbegreaterthanthan0.'],
  ['initialTemp', null, 'ValueRequired'],
  ['finalTemp', null, 'ValueRequired'],
  ['correctionFactor', null, 'ValueRequired'],
];

const UNIT_CASES: Array<[settings: Settings, controlName: string, expectedUnit: string]> = [
  [IMPERIAL_SETTINGS, 'specificHeat', 'Btu/(lb-℉)'],
  [METRIC_SETTINGS, 'specificHeat', 'kJ/(kg-℃)'],
  [IMPERIAL_SETTINGS, 'feedRate', 'lb/hr'],
  [METRIC_SETTINGS, 'feedRate', 'kg/hr'],
  [IMPERIAL_SETTINGS, 'initialTemp', '℉'],
  [METRIC_SETTINGS, 'initialTemp', '℃'],
  [IMPERIAL_SETTINGS, 'finalTemp', '℉'],
  [METRIC_SETTINGS, 'finalTemp', '℃'],
];

const ENERGY_SOURCE_CASES: Array<[button: string, costLabel: string, heatLabel: string, calculateEnabled: boolean]> = [
  ['Fuel', 'Fuel Cost', 'Available Heat', true],
  ['Steam-based', 'Fuel Cost', 'Boiler Efficiency', true],
  ['Electrotechnology', 'Energy Cost', 'System Efficiency', false],
];

function squash(text: string): string {
  return text.replace(/\s+/g, '');
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('FixtureFormComponent', () => {
  let component: FixtureFormComponent;
  let fixture: ComponentFixture<FixtureFormComponent>;
  let serviceMock: FixtureServiceMock;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function queryAll(selector: string): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll(selector));
  }

  function inputFor(controlName: string): HTMLInputElement | null {
    return query(`[formControlName="${controlName}"]`) as HTMLInputElement;
  }

  function formGroupFor(controlName: string): HTMLElement {
    return inputFor(controlName).closest('.form-group') as HTMLElement;
  }

  function errorTextFor(controlName: string): string | null {
    const alert = formGroupFor(controlName).querySelector('.alert-danger');
    return alert ? squash(alert.textContent) : null;
  }

  function labelTextFor(controlName: string): string {
    const label = formGroupFor(controlName).querySelector('label');
    return Array.from(label.querySelectorAll('span'))
      .map(span => normalize(span.textContent))
      .join('|');
  }

  function unitTextFor(controlName: string): string {
    return squash(formGroupFor(controlName).querySelector('.input-group .units').textContent);
  }

  function setDirtyValue(controlName: string, value: number | string | null): void {
    const control = component.fixtureForm.controls[controlName];
    control.setValue(value);
    control.markAsDirty();
    fixture.detectChanges();
  }

  function getButton(label: string): HTMLButtonElement {
    return queryAll('button').find(button => normalize(button.textContent) === label) as HTMLButtonElement;
  }

  function resultSections(): Array<[label: string, value: string]> {
    return queryAll('.form-group.m-0').map(group => [
      normalize(group.querySelector('label').textContent),
      normalize(group.querySelector('div').textContent),
    ]);
  }

  function createComponent(inputs: { isBaseline?: boolean, index?: number, settings?: Settings } = {}): void {
    fixture = TestBed.createComponent(FixtureFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', inputs.settings ?? IMPERIAL_SETTINGS);
    fixture.componentRef.setInput('isBaseline', inputs.isBaseline ?? true);
    fixture.componentRef.setInput('index', inputs.index ?? 0);
    fixture.componentRef.setInput('selected', true);
    fixture.componentRef.setInput('operatingHours', { hoursPerYear: 8760 });
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceMock = makeFixtureServiceMock();
    const materialDbSpy = jasmine.createSpyObj<SolidLoadMaterialDbService>('SolidLoadMaterialDbService', ['getAllWithObservable']);
    materialDbSpy.getAllWithObservable.and.returnValue(of(MATERIALS));

    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule, SharedPipesModule],
      declarations: [FixtureFormComponent, BsModalStubDirective],
      providers: [
        { provide: FixtureService, useValue: serviceMock },
        { provide: SolidLoadMaterialDbService, useValue: materialDbSpy },
        FixtureFormService,
        ConvertUnitsService,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('builds the baseline form from the loss at its index', () => {
      createComponent({ index: 1 });
      expect(component.fixtureForm.controls.name.value).toBe('Loss #2');
      expect(component.idString).toBe('_baseline_1');
    });

    it('builds the modification form from the modification loss', () => {
      createComponent({ isBaseline: false });
      expect(component.fixtureForm.controls.name.value).toBe('Mod Loss #1');
      expect(component.idString).toBe('_modification_0');
    });

    it('uses the specific heat of the selected material', () => {
      createComponent();
      expect(component.fixtureForm.controls.specificHeat.value).toBe(0.12);
      setDirtyValue('materialName', 13);
      component.setProperties();
      expect(component.fixtureForm.controls.specificHeat.value).toBe(0.2);
    });

    it('publishes the baseline energy source type', () => {
      serviceMock.baselineData.next([makeLoss({ energySourceType: 'Steam' })]);
      createComponent();
      expect(serviceMock.energySourceType.getValue()).toBe('Steam');
      expect(component.energyUnit).toBe('MMBtu');
    });

    it('follows the baseline energy source type in the modification form', () => {
      createComponent({ isBaseline: false });
      serviceMock.energySourceType.next('Electricity');
      expect(component.fixtureForm.controls.energySourceType.value).toBe('Electricity');
      expect(component.energyUnit).toBe('kWh');
    });

    it('sends the form loss to the service for calculation', () => {
      createComponent();
      expect(serviceMock.updateDataArray).toHaveBeenCalledWith(jasmine.objectContaining({ name: 'Loss #1' }), 0, true);
    });

    it('lists the materials', () => {
      createComponent();
      expect(queryAll('select[formControlName="materialName"] option').map(option => normalize(option.textContent)))
        .toEqual(['Carbon Steel', 'Aluminum']);
    });

    it('does not render the modals', () => {
      createComponent();
      expect(query('app-solid-load-charge-material')).toBeNull();
      expect(query('app-flue-gas-modal')).toBeNull();
      expect(query('app-operating-hours-modal')).toBeNull();
    });
  });

  describe('loss name', () => {
    it('shows the name with a remove link for baseline losses', () => {
      createComponent();
      const label = query('label.group-label');
      expect(normalize(label.querySelector('span:not(.fa)').textContent)).toBe('Loss #1');
      expect(normalize(label.querySelector('a').textContent)).toBe('+Remove Loss');
      expect(query('#equipmentName')).toBeNull();
    });

    it('hides the remove link for modification losses', () => {
      createComponent({ isBaseline: false });
      expect(query('label.group-label a')).toBeNull();
    });

    it('removes the loss when the remove link is clicked', () => {
      createComponent({ index: 1 });
      (query('label.group-label a') as HTMLElement).click();
      expect(serviceMock.removeLoss).toHaveBeenCalledWith(1);
    });

    it('switches to name editing and back', () => {
      createComponent();
      (query('.fa-pencil') as HTMLElement).click();
      fixture.detectChanges();
      expect(query('#equipmentName')).not.toBeNull();
      expect(query('.fa-pencil')).toBeNull();

      (query('.fa-save') as HTMLElement).click();
      fixture.detectChanges();
      expect(query('#equipmentName')).toBeNull();
      expect(query('.fa-pencil')).not.toBeNull();
    });

    it('shows the required name message while editing', () => {
      createComponent();
      component.editLossName();
      fixture.detectChanges();
      expect(query('label.group-label .alert-danger')).toBeNull();
      setDirtyValue('name', '');
      expect(normalize(query('label.group-label .alert-danger').textContent)).toBe('Please enter a loss name.');
    });
  });

  describe('first loss section', () => {
    it('shows energy source, hours, cost, and available heat for the first loss', () => {
      createComponent();
      expect(getButton('Fuel')).toBeTruthy();
      expect(inputFor('hoursPerYear')).not.toBeNull();
      expect(inputFor('fuelCost')).not.toBeNull();
      expect(inputFor('availableHeat')).not.toBeNull();
    });

    it('hides those fields for later losses', () => {
      createComponent({ index: 1 });
      expect(getButton('Fuel')).toBeUndefined();
      expect(inputFor('hoursPerYear')).toBeNull();
      expect(inputFor('fuelCost')).toBeNull();
      expect(inputFor('availableHeat')).toBeNull();
      expect(inputFor('feedRate')).not.toBeNull();
    });

    ENERGY_SOURCE_CASES.forEach(([button, costLabel, heatLabel, calculateEnabled]) => {
      it(`shows ${costLabel} and ${heatLabel} labels for ${button}`, () => {
        createComponent();
        getButton(button).click();
        fixture.detectChanges();
        expect(labelTextFor('fuelCost')).toBe(costLabel);
        expect(labelTextFor('availableHeat')).toBe(heatLabel);
        const links = Array.from(formGroupFor('availableHeat').querySelectorAll('label a'));
        expect(links.length).toBe(1);
        expect(links[0].classList.contains('disabled')).toBe(!calculateEnabled);
      });
    });

    it('shows the energy unit in the cost addon', () => {
      createComponent();
      getButton('Electrotechnology').click();
      fixture.detectChanges();
      expect(squash(formGroupFor('fuelCost').querySelector('.units').textContent)).toBe('$/kWh');
    });
  });

  describe('validation messages', () => {
    ERROR_CASES.forEach(([controlName, value, expected]) => {
      it(`shows "${expected}" for ${controlName} = ${value}`, () => {
        createComponent();
        setDirtyValue(controlName, value);
        expect(errorTextFor(controlName)).toBe(expected);
      });
    });

    it('shows the fuel cost required message when the control has a required error', () => {
      createComponent();
      component.fixtureForm.controls.fuelCost.setErrors({ required: true });
      component.fixtureForm.controls.fuelCost.markAsDirty();
      fixture.detectChanges();
      expect(errorTextFor('fuelCost')).toBe('ValueRequired');
    });

    it('hides the error message while an invalid control is pristine', () => {
      serviceMock.baselineData.next([makeLoss({ feedRate: null })]);
      createComponent();
      expect(component.fixtureForm.controls.feedRate.invalid).toBeTrue();
      expect(errorTextFor('feedRate')).toBeNull();
    });

    it('hides the error message once a dirty control is valid again', () => {
      createComponent();
      setDirtyValue('feedRate', 0);
      setDirtyValue('feedRate', 500);
      expect(errorTextFor('feedRate')).toBeNull();
    });
  });

  describe('units', () => {
    UNIT_CASES.forEach(([settings, controlName, expectedUnit]) => {
      it(`shows ${expectedUnit} for ${controlName} with ${settings.unitsOfMeasure} settings`, () => {
        createComponent({ settings });
        expect(unitTextFor(controlName)).toBe(expectedUnit);
      });
    });
  });

  describe('loss results', () => {
    it('hides the results when there is no result for the loss', () => {
      createComponent();
      expect(resultSections()).toEqual([]);
    });

    it('shows the fixture and gross loss with units', () => {
      serviceMock.output.next(makeOutput([{ fixtureLoss: 123.456, grossLoss: 154.32, energyUnit: 'MMBtu' }]));
      createComponent();
      expect(resultSections()).toEqual([
        ['Fixture Loss', '123.456 MMBtu/hr'],
        ['Gross Loss', '154.320 MMBtu/hr'],
      ]);
    });

    it('shows dashes for zero results', () => {
      serviceMock.output.next(makeOutput([{ fixtureLoss: 0, grossLoss: 0, energyUnit: 'MMBtu' }]));
      createComponent();
      expect(resultSections()).toEqual([
        ['Fixture Loss', '— —'],
        ['Gross Loss', '— —'],
      ]);
    });

    it('reads the modification result for modification forms', () => {
      serviceMock.output.next(makeOutput(
        [{ fixtureLoss: 1, grossLoss: 1, energyUnit: 'MMBtu' }],
        [{ fixtureLoss: 2, grossLoss: 0, energyUnit: 'MMBtu' }],
      ));
      createComponent({ isBaseline: false });
      expect(resultSections()).toEqual([
        ['Fixture Loss', '2.00000 MMBtu/hr'],
        ['Gross Loss', '— —'],
      ]);
    });

    it('updates the result when the index changes', () => {
      serviceMock.output.next(makeOutput([
        { fixtureLoss: 0, grossLoss: 0, energyUnit: 'MMBtu' },
        { fixtureLoss: 5, grossLoss: 5, energyUnit: 'MMBtu' },
      ]));
      createComponent({ index: 1 });
      fixture.componentRef.setInput('index', 0);
      fixture.detectChanges();
      expect(resultSections()).toEqual([
        ['Fixture Loss', '— —'],
        ['Gross Loss', '— —'],
      ]);
    });
  });

  describe('selected state', () => {
    it('disables the form when deselected and enables it again when selected', fakeAsync(() => {
      createComponent();
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.fixtureForm.disabled).toBeTrue();

      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      flushMicrotasks();
      expect(component.fixtureForm.enabled).toBeTrue();
    }));
  });

  describe('reset and example observers', () => {
    it('rebuilds the form from the service data on reset', () => {
      createComponent();
      serviceMock.baselineData.next([makeLoss({ name: 'Reset Loss' })]);
      serviceMock.resetData.next(true);
      fixture.detectChanges();
      expect(normalize(query('label.group-label span:not(.fa)').textContent)).toBe('Reset Loss');
    });

    it('rebuilds the form from the service data on generate example', () => {
      createComponent();
      serviceMock.baselineData.next([makeLoss({ name: 'Example Loss' })]);
      serviceMock.generateExample.next(true);
      fixture.detectChanges();
      expect(component.fixtureForm.controls.name.value).toBe('Example Loss');
    });
  });

  describe('focus', () => {
    it('sets the current help field', () => {
      createComponent();
      inputFor('feedRate').dispatchEvent(new Event('focus'));
      expect(serviceMock.currentField.getValue()).toBe('feedRate');
    });
  });

  describe('material modal', () => {
    beforeEach(() => {
      createComponent();
    });

    it('opens from the Add New Material link', () => {
      const link = queryAll('a').find(anchor => normalize(anchor.textContent) === 'Add New Material');
      link.click();
      fixture.detectChanges();
      expect(query('app-solid-load-charge-material')).not.toBeNull();
      expect(serviceMock.modalOpen.getValue()).toBeTrue();
      expect((component.materialModal as unknown as BsModalStubDirective).show).toHaveBeenCalled();
    });

    it('selects the new material when closed with one', fakeAsync(() => {
      component.initMaterialModal();
      fixture.detectChanges();
      component.hideMaterialModal({ substance: 'Aluminum' });
      flushMicrotasks();
      fixture.detectChanges();
      expect(component.fixtureForm.controls.materialName.value).toBe(13);
      expect(component.fixtureForm.controls.specificHeat.value).toBe(0.2);
      expect(query('app-solid-load-charge-material')).toBeNull();
      expect(serviceMock.modalOpen.getValue()).toBeFalse();
    }));

    it('closes without changes', fakeAsync(() => {
      component.initMaterialModal();
      fixture.detectChanges();
      component.hideMaterialModal();
      flushMicrotasks();
      fixture.detectChanges();
      expect(component.fixtureForm.controls.materialName.value).toBe(1);
      expect(query('app-solid-load-charge-material')).toBeNull();
    }));
  });

  describe('flue gas modal', () => {
    beforeEach(() => {
      createComponent();
    });

    it('opens from the Calculate link', () => {
      (formGroupFor('availableHeat').querySelector('a.click-link') as HTMLElement).click();
      fixture.detectChanges();
      expect(query('app-flue-gas-modal')).not.toBeNull();
      expect(serviceMock.modalOpen.getValue()).toBeTrue();
      expect((component.flueGasModal as unknown as BsModalStubDirective).show).toHaveBeenCalled();
    });

    it('applies the calculated available heat when closed with data', () => {
      component.initFlueGasModal();
      fixture.detectChanges();
      component.hideFlueGasModal({ calculatedAvailableHeat: 72.345 } as FlueGasModalData);
      fixture.detectChanges();
      expect(component.fixtureForm.controls.availableHeat.value).toBe(72.3);
      expect(query('app-flue-gas-modal')).toBeNull();
      expect(serviceMock.modalOpen.getValue()).toBeFalse();
    });
  });

  describe('operating hours modal', () => {
    beforeEach(() => {
      createComponent();
    });

    it('opens from the calculator icon', () => {
      (query('.op-hour-addon a') as HTMLElement).click();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();
    });

    it('applies the saved operating hours and closes', () => {
      component.openOperatingHoursModal();
      fixture.detectChanges();
      component.updateOperatingHours({ hoursPerYear: 4000 });
      fixture.detectChanges();
      expect(component.fixtureForm.controls.hoursPerYear.value).toBe(4000);
      expect(serviceMock.operatingHours).toEqual({ hoursPerYear: 4000 });
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('closes without changes', () => {
      component.openOperatingHoursModal();
      fixture.detectChanges();
      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
      expect(component.fixtureForm.controls.hoursPerYear.value).toBe(8760);
    });
  });

  describe('destroy', () => {
    it('stops following reset, output, and energy source changes', () => {
      createComponent({ isBaseline: false });
      const form = component.fixtureForm;
      const lossResult = component.lossResult;
      fixture.destroy();
      serviceMock.resetData.next(true);
      serviceMock.output.next(makeOutput([], [{ fixtureLoss: 9, grossLoss: 9 }]));
      serviceMock.energySourceType.next('Steam');
      expect(component.fixtureForm).toBe(form);
      expect(component.lossResult).toBe(lossResult);
      expect(component.fixtureForm.controls.energySourceType.value).toBe('Fuel');
    });
  });
});
