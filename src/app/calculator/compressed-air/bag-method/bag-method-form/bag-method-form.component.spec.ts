import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BagMethodFormComponent } from './bag-method-form.component';
import { BagMethodInput, BagMethodOutput } from '../../../../shared/models/standalone';
import { Settings } from '../../../../shared/models/settings';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function makeInput(overrides: Partial<BagMethodInput> = {}): BagMethodInput {
  return { operatingTime: 8760, bagFillTime: 50, bagVolume: 45, ...overrides };
}

function makeOutput(overrides: Partial<BagMethodOutput> = {}): BagMethodOutput {
  return { flowRate: 12.345, annualConsumption: 6789.123, ...overrides };
}

describe('BagMethodFormComponent', () => {
  let component: BagMethodFormComponent;
  let fixture: ComponentFixture<BagMethodFormComponent>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function resultText(label: string): string {
    const groups: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.form-group'));
    const group = groups.find(g => g.querySelector('label')?.textContent.trim() === label);
    return Array.from(group.querySelectorAll('strong')).map(s => s.textContent.trim()).join('|');
  }

  function createComponent(settings: Settings = IMPERIAL_SETTINGS, index: number = 0): void {
    fixture = TestBed.createComponent(BagMethodFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.componentRef.setInput('inputs', makeInput());
    fixture.componentRef.setInput('outputs', makeOutput());
    fixture.componentRef.setInput('index', index);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [BagMethodFormComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('rendering', () => {
    it('labels the leak with its one-based index', () => {
      createComponent(IMPERIAL_SETTINGS, 2);
      expect(query('label.bold').textContent.trim()).toBe('Leak 3');
    });

    it('renders the formatted outputs', () => {
      createComponent();
      expect(resultText('Flow Rate')).toBe('12.35|scfm');
      expect(resultText('Annual Consumption')).toBe('6,789.12|scf');
    });
  });

  describe('template visibility: units', () => {
    it('shows imperial units when not metric', () => {
      createComponent(IMPERIAL_SETTINGS);
      const bagVolumeUnits = query('#bagVolume').parentElement.querySelectorAll('.units');
      expect(bagVolumeUnits.length).toBe(1);
      expect(bagVolumeUnits[0].textContent.trim()).toBe('gal');
      expect(resultText('Flow Rate')).toBe('12.35|scfm');
      expect(resultText('Annual Consumption')).toBe('6,789.12|scf');
    });

    it('shows metric units when metric', () => {
      createComponent(METRIC_SETTINGS);
      const bagVolumeUnits = query('#bagVolume').parentElement.querySelectorAll('.units');
      expect(bagVolumeUnits.length).toBe(1);
      expect(bagVolumeUnits[0].textContent.trim()).toBe('L');
      expect(resultText('Flow Rate')).toBe('12.35|m3/min');
      expect(resultText('Annual Consumption')).toBe('6,789.12|Nm3');
    });
  });

  describe('user actions', () => {
    beforeEach(() => createComponent(IMPERIAL_SETTINGS, 1));

    it('emits calculate with the inputs and index', () => {
      const spy = jasmine.createSpy('calculate');
      component.calculate.subscribe(spy);
      component.emitChange();
      expect(spy).toHaveBeenCalledWith({ inputs: component.inputs, index: 1 });
    });

    it('emits deleteLeakage with the index when Delete Leak is clicked', () => {
      const spy = jasmine.createSpy('deleteLeakage');
      component.deleteLeakage.subscribe(spy);
      (query('.btn-delete-leak') as HTMLElement).click();
      expect(spy).toHaveBeenCalledWith(1);
    });

    it('emits the focused field name', () => {
      const spy = jasmine.createSpy('emitChangeField');
      component.emitChangeField.subscribe(spy);
      component.changeField('fillTime');
      expect(spy).toHaveBeenCalledWith('fillTime');
    });
  });
});
