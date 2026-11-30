import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BagMethodComponent } from './bag-method.component';
import { BagMethodFormComponent } from './bag-method-form/bag-method-form.component';
import { BagMethodService } from './bag-method.service';
import { StandaloneService } from '../../standalone.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { BagMethodInput, BagMethodOutput } from '../../../shared/models/standalone';
import { Settings } from '../../../shared/models/settings';
import { OperatingHours } from '../../../shared/models/operations';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeInput(overrides: Partial<BagMethodInput> = {}): BagMethodInput {
  return { operatingTime: 0, bagFillTime: 10, bagVolume: 20, ...overrides };
}

// Each leak's flow rate is its bagFillTime, so outputs are easy to trace per leak.
function fakeBagMethod(input: BagMethodInput): BagMethodOutput {
  return { flowRate: input.bagFillTime, annualConsumption: input.bagFillTime * 100 };
}

describe('BagMethodComponent', () => {
  let component: BagMethodComponent;
  let fixture: ComponentFixture<BagMethodComponent>;
  let service: BagMethodService;
  let standaloneServiceSpy: jasmine.SpyObj<StandaloneService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let settingsDbServiceMock: Partial<SettingsDbService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function leakForms(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('app-bag-method-form'));
  }

  function totalText(label: string): string {
    const groups: HTMLElement[] = Array.from(query('form').querySelectorAll('.form-group'));
    const group = groups.find(g => g.querySelector('label')?.textContent.trim() === label);
    return Array.from(group.querySelectorAll('strong')).map(s => s.textContent.trim()).join('|');
  }

  function helpTitles(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info div.my-2 h6'))
      .map((h: HTMLElement) => h.childNodes[0].textContent.trim());
  }

  function createComponent(settings?: Settings): void {
    fixture = TestBed.createComponent(BagMethodComponent);
    component = fixture.componentInstance;
    if (settings) {
      fixture.componentRef.setInput('settings', settings);
    }
    fixture.detectChanges();
  }

  beforeEach(async () => {
    standaloneServiceSpy = jasmine.createSpyObj('StandaloneService', ['bagMethod']);
    standaloneServiceSpy.bagMethod.and.callFake(fakeBagMethod);
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    settingsDbServiceMock = { globalSettings: { ...METRIC_SETTINGS } as Settings };

    await TestBed.configureTestingModule({
      declarations: [BagMethodComponent, BagMethodFormComponent],
      providers: [
        BagMethodService,
        ConvertUnitsService,
        { provide: StandaloneService, useValue: standaloneServiceSpy },
        { provide: SettingsDbService, useValue: settingsDbServiceMock },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    service = TestBed.inject(BagMethodService);
  });

  describe('initialization', () => {
    it('sends the analytics event and uses the service inputs', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(analyticsServiceSpy.sendEvent).toHaveBeenCalledWith('calculator-CA-bag-method');
      expect(component.inputs).toBe(service.bagMethodInputs);
      expect(component.settings).toBe(IMPERIAL_SETTINGS);
    });

    it('falls back to global settings when none are provided', () => {
      createComponent();
      expect(component.settings).toBe(settingsDbServiceMock.globalSettings);
    });

    it('calculates each leak with the operating hours copied in', () => {
      service.bagMethodInputs = { operatingHours: 4000, inputsArray: [makeInput({ bagFillTime: 2 }), makeInput({ bagFillTime: 3 })] };
      createComponent(IMPERIAL_SETTINGS);
      expect(standaloneServiceSpy.bagMethod).toHaveBeenCalledTimes(2);
      expect(standaloneServiceSpy.bagMethod.calls.argsFor(0)[0].operatingTime).toBe(4000);
      expect(standaloneServiceSpy.bagMethod.calls.argsFor(0)[1]).toBe(IMPERIAL_SETTINGS);
      expect(component.outputsArray).toEqual([fakeBagMethod(makeInput({ bagFillTime: 2 })), fakeBagMethod(makeInput({ bagFillTime: 3 }))]);
      expect(component.outputs).toEqual({ flowRate: 5, annualConsumption: 500 });
    });
  });

  describe('calculation output rendering', () => {
    it('renders totals and updates them when inputs change', () => {
      service.bagMethodInputs = { operatingHours: 8760, inputsArray: [makeInput({ bagFillTime: 2 })] };
      createComponent(IMPERIAL_SETTINGS);
      expect(totalText('Total Flow Rate')).toBe('2|scfm');
      expect(totalText('Total Annual Compressed Air Leakage')).toBe('200|scf');

      component.inputs.inputsArray[0].bagFillTime = 7;
      component.calculateAnnualConsumption();
      fixture.detectChanges();
      expect(totalText('Total Flow Rate')).toBe('7|scfm');
      expect(totalText('Total Annual Compressed Air Leakage')).toBe('700|scf');
    });
  });

  describe('template visibility: units', () => {
    beforeEach(() => {
      service.bagMethodInputs = { operatingHours: 8760, inputsArray: [makeInput()] };
    });

    it('shows imperial total units', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(totalText('Total Flow Rate')).toBe('10|scfm');
      expect(totalText('Total Annual Compressed Air Leakage')).toBe('1,000|scf');
    });

    it('shows metric total units', () => {
      createComponent(METRIC_SETTINGS);
      expect(totalText('Total Flow Rate')).toBe('10|m3/min');
      expect(totalText('Total Annual Compressed Air Leakage')).toBe('1,000|Nm3');
    });

    it('shows no total units for other unit systems', () => {
      createComponent({ unitsOfMeasure: 'Custom' } as Settings);
      expect(totalText('Total Flow Rate')).toBe('10');
      expect(totalText('Total Annual Compressed Air Leakage')).toBe('1,000');
    });
  });

  describe('template visibility: operating hours modal', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    it('is hidden by default', () => {
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('opens from the calculator link and closes again', () => {
      (query('.op-hour-addon a') as HTMLElement).click();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).not.toBeNull();

      component.closeOperatingHoursModal();
      fixture.detectChanges();
      expect(query('app-operating-hours-modal')).toBeNull();
    });

    it('saves operating hours, closes the modal, and recalculates', () => {
      component.openOperatingHoursModal();
      fixture.detectChanges();
      standaloneServiceSpy.bagMethod.calls.reset();
      const opHours = { hoursPerYear: 5000 } as OperatingHours;

      component.updateOperatingHours(opHours);
      fixture.detectChanges();

      expect(service.operatingHours).toBe(opHours);
      expect(component.inputs.operatingHours).toBe(5000);
      expect(standaloneServiceSpy.bagMethod.calls.argsFor(0)[0].operatingTime).toBe(5000);
      expect(query('app-operating-hours-modal')).toBeNull();
    });
  });

  describe('template visibility: help', () => {
    it('shows no field help by default', () => {
      createComponent(IMPERIAL_SETTINGS);
      expect(helpTitles()).toEqual([]);
    });

    const cases: Array<{ field: string, title: string }> = [
      { field: 'operatingHours', title: 'Operating Time' },
      { field: 'fillTime', title: 'Bag Fill Time' },
      { field: 'height', title: 'Height of Bag' },
      { field: 'diameter', title: 'Diameter of Bag' },
    ];
    cases.forEach(({ field, title }) => {
      it(`shows only the ${field} help`, () => {
        createComponent(IMPERIAL_SETTINGS);
        component.changeField(field);
        fixture.detectChanges();
        expect(helpTitles()).toEqual([title]);
      });
    });

    it('updates the help from a leak form focus event', () => {
      createComponent(IMPERIAL_SETTINGS);
      const form: BagMethodFormComponent = fixture.debugElement.query(d => d.name === 'app-bag-method-form').componentInstance;
      form.changeField('fillTime');
      fixture.detectChanges();
      expect(helpTitles()).toEqual(['Bag Fill Time']);
    });
  });

  describe('leak list', () => {
    beforeEach(() => {
      service.bagMethodInputs = { operatingHours: 8760, inputsArray: [makeInput({ bagFillTime: 1 }), makeInput({ bagFillTime: 2 })] };
      createComponent(IMPERIAL_SETTINGS);
    });

    it('renders one form per leak with its input, output, and index', () => {
      const forms = fixture.debugElement.queryAll(d => d.name === 'app-bag-method-form')
        .map(d => d.componentInstance as BagMethodFormComponent);
      expect(forms.length).toBe(2);
      expect(forms[1].inputs).toBe(component.inputs.inputsArray[1]);
      expect(forms[1].outputs).toBe(component.outputsArray[1]);
      expect(forms[1].index).toBe(1);
      expect(forms[1].settings).toBe(IMPERIAL_SETTINGS);
      expect(leakForms().map(f => f.querySelector('label.bold').textContent.trim())).toEqual(['Leak 1', 'Leak 2']);
    });

    it('adds a leak with zeroed values from the link', () => {
      const addLink = Array.from(fixture.nativeElement.querySelectorAll('a.click-link'))
        .find((a: HTMLElement) => a.textContent.includes('Add New Leak')) as HTMLElement;
      addLink.click();
      fixture.detectChanges();
      expect(leakForms().length).toBe(3);
      expect(component.inputs.inputsArray[2]).toEqual({ operatingTime: 8760, bagFillTime: 0, bagVolume: 0 });
      expect(component.outputsArray[2]).toEqual({ flowRate: 0, annualConsumption: 0 });
    });

    it('deletes a leak from its form and recalculates', () => {
      (leakForms()[0].querySelector('.btn-delete-leak') as HTMLElement).click();
      fixture.detectChanges();
      expect(leakForms().length).toBe(1);
      expect(component.inputs.inputsArray[0].bagFillTime).toBe(2);
      expect(component.outputs.flowRate).toBe(2);
      expect(totalText('Total Flow Rate')).toBe('2|scfm');
    });

    it('tracks leak forms by identity: deleting the first keeps the second form node', () => {
      const secondNode = leakForms()[1];
      component.deleteLeakage(0);
      fixture.detectChanges();
      expect(leakForms().length).toBe(1);
      expect(leakForms()[0]).toBe(secondNode);
      expect(leakForms()[0].querySelector('label.bold').textContent.trim()).toBe('Leak 1');
    });

    it('recalculates when a leak form emits calculate', () => {
      standaloneServiceSpy.bagMethod.calls.reset();
      component.inputs.inputsArray[1].bagFillTime = 9;
      const form: BagMethodFormComponent = fixture.debugElement.queryAll(d => d.name === 'app-bag-method-form')[1].componentInstance;
      form.emitChange();
      fixture.detectChanges();
      expect(standaloneServiceSpy.bagMethod).toHaveBeenCalledTimes(2);
      expect(totalText('Total Flow Rate')).toBe('10|scfm');
    });
  });

  describe('buttons', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS));

    function button(text: string): HTMLButtonElement {
      return Array.from(fixture.nativeElement.querySelectorAll('button'))
        .find((b: HTMLButtonElement) => b.textContent.trim() === text) as HTMLButtonElement;
    }

    it('generates the example', () => {
      button('Generate Example').click();
      fixture.detectChanges();
      expect(component.inputs).toEqual(service.getExample(IMPERIAL_SETTINGS));
      expect(leakForms().length).toBe(2);
      expect(totalText('Total Flow Rate')).toBe('410|scfm');
    });

    it('resets to the default data', () => {
      button('Generate Example').click();
      fixture.detectChanges();
      button('Reset Data').click();
      fixture.detectChanges();
      expect(component.inputs.operatingHours).toBe(8760);
      expect(component.inputs.inputsArray.length).toBe(1);
      expect(component.inputs.inputsArray[0].bagFillTime).toBe(0);
      expect(leakForms().length).toBe(1);
      expect(totalText('Total Flow Rate')).toBe('0|scfm');
    });
  });

  describe('small screen tabs', () => {
    it('sets the selected tab', () => {
      createComponent(IMPERIAL_SETTINGS);
      component.setSmallScreenTab('details');
      expect(component.smallScreenTab).toBe('details');
    });
  });

  describe('destroy', () => {
    it('writes the current inputs back to the service', () => {
      createComponent(IMPERIAL_SETTINGS);
      component.btnGenerateExample();
      const current = component.inputs;
      fixture.destroy();
      expect(service.bagMethodInputs).toBe(current);
    });
  });
});
