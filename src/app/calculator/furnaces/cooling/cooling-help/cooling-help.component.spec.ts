import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { CoolingHelpComponent } from './cooling-help.component';
import { CoolingService } from '../cooling.service';
import { Settings } from '../../../../shared/models/settings';

const FIELD_CASES: Array<{ field: string, title: string }> = [
  { field: 'operationHours', title: 'Annual Operating Hours' },
  { field: 'fuelCost', title: 'Fuel Cost' },
  { field: 'energySourceType', title: 'Energy Source' },
  { field: 'coolingMedium', title: 'Cooling Medium' },
  { field: 'inletTemp', title: 'Inlet Temperature' },
  { field: 'outletTemp', title: 'Outlet Temperature' },
  { field: 'correctionFactor', title: 'Correction Factor' },
  { field: 'gasFlow', title: 'Gas Flow' },
  { field: 'gasDensity', title: 'Gas Density' },
  { field: 'avgSpecificHeatGas', title: 'Average Specific Heat of Gas' },
  { field: 'liquidFlow', title: 'Liquid Flow' },
  { field: 'density', title: 'Density' },
  { field: 'avgSpecificHeatLiquid', title: 'Average Specific Heat of Liquid' },
];

describe('CoolingHelpComponent', () => {
  let component: CoolingHelpComponent;
  let fixture: ComponentFixture<CoolingHelpComponent>;
  let coolingService: { currentField: BehaviorSubject<string> };

  function helpTitles(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info > div.my-2 > h6'))
      .map((h: HTMLElement) => h.childNodes[0].textContent.trim())
      .filter(title => title.length > 0);
  }

  function suggestions(): HTMLElement {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info > div.my-2'))
      .find((div: HTMLElement) => div.textContent.includes('Insulate water or air cooled parts')) as HTMLElement;
  }

  beforeEach(async () => {
    coolingService = { currentField: new BehaviorSubject<string>('default') };
    await TestBed.configureTestingModule({
      declarations: [CoolingHelpComponent],
      providers: [{ provide: CoolingService, useValue: coolingService }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(CoolingHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('follows the current field from the service', () => {
      expect(component.currentField).toBe('default');
      coolingService.currentField.next('gasFlow');
      expect(component.currentField).toBe('gasFlow');
    });
  });

  describe('template visibility: field help', () => {
    it('shows no field help for the default field', () => {
      expect(helpTitles()).toEqual([]);
    });

    FIELD_CASES.forEach(({ field, title }) => {
      it(`shows only the ${field} help`, () => {
        coolingService.currentField.next(field);
        fixture.detectChanges();
        expect(helpTitles()).toEqual([title]);
      });
    });

    it('shows the operating hours range table only for operating hours', () => {
      coolingService.currentField.next('operationHours');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('table')).not.toBeNull();
      coolingService.currentField.next('fuelCost');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('table')).toBeNull();
    });
  });

  describe('template visibility: savings suggestions', () => {
    it('collapses suggestions by default', () => {
      expect(suggestions()).toBeUndefined();
      expect(fixture.nativeElement.querySelector('.fa-chevron-right')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.fa-chevron-down')).toBeNull();
    });

    it('expands and collapses suggestions on toggle', () => {
      component.toggleSuggestions();
      fixture.detectChanges();
      expect(suggestions()).toBeDefined();
      expect(fixture.nativeElement.querySelector('.fa-chevron-down')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.fa-chevron-right')).toBeNull();

      component.toggleSuggestions();
      fixture.detectChanges();
      expect(suggestions()).toBeUndefined();
    });
  });

  describe('destroy', () => {
    it('stops following the current field after destroy', () => {
      fixture.destroy();
      coolingService.currentField.next('gasFlow');
      expect(component.currentField).toBe('default');
    });
  });
});
