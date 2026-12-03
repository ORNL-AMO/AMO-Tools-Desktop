import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { UnitConverterComponent } from './unit-converter.component';
import { UnitConverterService } from './unit-converter.service';
import { ConvertUnitsService } from '../../../shared/convert-units/convert-units.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { SortByPipe } from '../../../shared/shared-pipes/sort-by.pipe';

describe('UnitConverterComponent', () => {
  let component: UnitConverterComponent;
  let fixture: ComponentFixture<UnitConverterComponent>;
  let analyticsSpy: jasmine.SpyObj<AnalyticsService>;
  let unitConverterService: UnitConverterService;

  beforeEach(async () => {
    analyticsSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);
    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [UnitConverterComponent, SortByPipe],
      providers: [
        UnitConverterService,
        ConvertUnitsService,
        { provide: AnalyticsService, useValue: analyticsSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    unitConverterService = TestBed.inject(UnitConverterService);
    fixture = TestBed.createComponent(UnitConverterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('sends the analytics event', () => {
      expect(analyticsSpy.sendEvent).toHaveBeenCalledWith('calculator-UTIL-unit-converter');
    });

    it('defaults to energy kWh -> MMBtu with value 1', () => {
      expect(component.measure).toBe('energy');
      expect(component.from).toBe('kWh');
      expect(component.to).toBe('MMBtu');
      expect(component.value1).toBe(1);
      expect(component.value2).toBeGreaterThan(0);
    });
  });

  describe('template: measure options', () => {
    it('renders one option per measure, sorted by display ascending', () => {
      const options: HTMLOptionElement[] = Array.from(fixture.nativeElement.querySelectorAll('#type option'));
      const labels = options.map(o => o.textContent.trim());
      expect(labels.length).toBe(component.options.length);
      const expected = component.options.map(o => o.display).sort((a, b) => a.localeCompare(b));
      expect(labels).toEqual(expected);
    });
  });

  describe('user actions', () => {
    it('swapUnits swaps from and to and recalculates', () => {
      const before = component.value2;
      component.swapUnits();
      expect(component.from).toBe('MMBtu');
      expect(component.to).toBe('kWh');
      expect(component.value2).not.toBe(before);
    });

    it('getMeasures switches to the first two units of the new measure', () => {
      component.measure = 'length';
      component.getMeasures();
      expect(component.from).toBe(component.possibilities[0].unit);
      expect(component.to).toBe(component.possibilities[1].unit);
      expect(component.value1).toBe(1);
    });
  });

  describe('destroy', () => {
    it('stores current values on the service', () => {
      component.value1 = 5;
      fixture.destroy();
      expect(unitConverterService.value1).toBe(5);
      expect(unitConverterService.from).toBe('kWh');
      expect(unitConverterService.to).toBe('MMBtu');
      expect(unitConverterService.measure).toBe('energy');
    });
  });
});
