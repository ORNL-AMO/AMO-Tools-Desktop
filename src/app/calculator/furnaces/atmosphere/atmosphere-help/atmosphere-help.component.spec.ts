import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AtmosphereHelpComponent } from './atmosphere-help.component';
import { AtmosphereService } from '../atmosphere.service';
import { Settings } from '../../../../shared/models/settings';

const FIELD_CASES: Array<{ field: string, title: string }> = [
  { field: 'operationHours', title: 'Annual Operating Hours' },
  { field: 'fuelCost', title: 'Fuel Cost' },
  { field: 'energySourceType', title: 'Energy Source' },
  { field: 'materialName', title: 'Atmosphere Gas' },
  { field: 'specificHeat', title: 'Average Specific Heat of Gas' },
  { field: 'inletTemp', title: 'Inlet Temperature' },
  { field: 'outletTemp', title: 'Outlet Temperature' },
  { field: 'flowRate', title: 'Flow Rate' },
  { field: 'correctionFactor', title: 'Correction Factor' },
];

describe('AtmosphereHelpComponent', () => {
  let component: AtmosphereHelpComponent;
  let fixture: ComponentFixture<AtmosphereHelpComponent>;
  let serviceStub: Partial<AtmosphereService>;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function normalize(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function fieldBlocks(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info > div.my-2'))
      .filter((el: HTMLElement) => el.querySelector('h6') && !el.querySelector('ul')) as Array<HTMLElement>;
  }

  function suggestions(): HTMLElement | null {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info > div.my-2'))
      .find((el: HTMLElement) => el.querySelector('ul')) as HTMLElement ?? null;
  }

  function createComponent(): void {
    fixture = TestBed.createComponent(AtmosphereHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.detectChanges();
  }

  function setField(field: string): void {
    serviceStub.currentField.next(field);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceStub = { currentField: new BehaviorSubject<string>('default') };
    await TestBed.configureTestingModule({
      declarations: [AtmosphereHelpComponent],
      providers: [{ provide: AtmosphereService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('tracks the current field from the service', () => {
      createComponent();
      expect(component.currentField).toBe('default');
      setField('flowRate');
      expect(component.currentField).toBe('flowRate');
    });

    it('unsubscribes on destroy', () => {
      createComponent();
      fixture.destroy();
      serviceStub.currentField.next('flowRate');
      expect(component.currentField).toBe('default');
    });
  });

  describe('template visibility: savings suggestions', () => {
    it('hides suggestions by default', () => {
      createComponent();
      expect(suggestions()).toBeNull();
      expect(query('.fa-chevron-right')).not.toBeNull();
      expect(query('.fa-chevron-down')).toBeNull();
    });

    it('toggles suggestions when the label is clicked', () => {
      createComponent();
      query('label.p-1').click();
      fixture.detectChanges();
      expect(normalize(suggestions())).toContain('Optimize (minimize) use of process atmosphere flow rate');
      expect(query('.fa-chevron-down')).not.toBeNull();
      expect(query('.fa-chevron-right')).toBeNull();

      query('label.p-1').click();
      fixture.detectChanges();
      expect(suggestions()).toBeNull();
    });
  });

  describe('template visibility: field help', () => {
    it('shows no field help for the default field', () => {
      createComponent();
      expect(fieldBlocks().length).toBe(0);
    });

    FIELD_CASES.forEach(({ field, title }) => {
      it(`shows only the ${field} help`, () => {
        createComponent();
        setField(field);
        const blocks = fieldBlocks();
        expect(blocks.length).toBe(1);
        expect(normalize(blocks[0].querySelector('h6')).startsWith(title)).toBeTrue();
      });
    });

    it('shows the operating hours range table', () => {
      createComponent();
      setField('operationHours');
      expect(Array.from(fieldBlocks()[0].querySelectorAll('td')).map(normalize)).toEqual(['0 hrs/yr', '8760 hrs/yr']);
    });

    it('shows field help alongside open suggestions', () => {
      createComponent();
      component.toggleSuggestions();
      setField('flowRate');
      expect(suggestions()).not.toBeNull();
      expect(fieldBlocks().length).toBe(1);
    });
  });
});
