import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BinDetailFormComponent } from './bin-detail-form.component';
import { BoundWarnings, CaseParameter, WeatherBinCase, WeatherBinsInput, WeatherBinsService } from '../../weather-bins.service';
import { ConvertUnitsService } from '../../../../../shared/convert-units/convert-units.service';
import { Settings } from '../../../../../shared/models/settings';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

function makeCaseParameter(lowerBound: number, upperBound: number, overrides: Partial<CaseParameter> = {}): CaseParameter {
  return { field: 'RHum (%)', lowerBound, upperBound, ...overrides };
}

function makeCase(lowerBound: number, upperBound: number, caseParameters: CaseParameter[] = [], overrides: Partial<WeatherBinCase> = {}): WeatherBinCase {
  return {
    caseName: `Bin ${lowerBound}`,
    field: 'Dry-bulb (C)',
    lowerBound,
    upperBound,
    caseParameters,
    totalNumberOfDataPoints: 0,
    ...overrides,
  };
}

function makeInput(cases: WeatherBinCase[]): WeatherBinsInput {
  return {
    fileName: 'file.csv',
    startDay: 1,
    startMonth: 0,
    endDay: 31,
    endMonth: 11,
    cases,
    graphType: 'bar',
    binParameters: [{ name: 'Dry-bulb (C)', range: 10, startingValue: 0, endValue: 20 }],
    totalDataPoints: 0,
  };
}

describe('BinDetailFormComponent', () => {
  let component: BinDetailFormComponent;
  let fixture: ComponentFixture<BinDetailFormComponent>;
  let weatherBinsService: WeatherBinsService;

  const query = (selector: string) => fixture.nativeElement.querySelector(selector);
  const queryAll = (selector: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(selector));

  async function createComponent(parameterIndex: number, input: WeatherBinsInput) {
    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [BinDetailFormComponent],
      providers: [WeatherBinsService, ConvertUnitsService],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    weatherBinsService = TestBed.inject(WeatherBinsService);
    weatherBinsService.inputData.next(input);
    spyOn(weatherBinsService, 'save');
    fixture = TestBed.createComponent(BinDetailFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', MOCK_SETTINGS);
    fixture.componentRef.setInput('parameterIndex', parameterIndex);
    fixture.detectChanges();
  }

  function expand() {
    component.toggleCollapse();
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('uses the cases as bins for the Y parameter (index 0)', async () => {
      const input = makeInput([makeCase(0, 10), makeCase(10, 20)]);
      await createComponent(0, input);
      expect(component.isYParameter).toBeTrue();
      expect(component.parameterBins).toBe(input.cases);
    });

    it('uses the first case parameters as bins for the X parameter (index 1)', async () => {
      const input = makeInput([makeCase(0, 10, [makeCaseParameter(0, 50), makeCaseParameter(50, 100)])]);
      await createComponent(1, input);
      expect(component.isYParameter).toBeFalse();
      expect(component.parameterBins).toBe(input.cases[0].caseParameters);
    });

    it('leaves bins undefined for the X parameter when there are no cases', async () => {
      await createComponent(1, makeInput([]));
      expect(component.parameterBins).toBeUndefined();
    });

    it('starts collapsed', async () => {
      await createComponent(0, makeInput([makeCase(0, 10)]));
      expect(component.isCollapsed).toBeTrue();
    });
  });

  describe('inputData observer', () => {
    it('updates bins when the service emits new input data', async () => {
      await createComponent(0, makeInput([makeCase(0, 10)]));
      const next = makeInput([makeCase(0, 5), makeCase(5, 10), makeCase(10, 15)]);
      weatherBinsService.inputData.next(next);
      expect(component.parameterBins).toBe(next.cases);
    });
  });

  describe('user actions', () => {
    it('toggleCollapse flips the collapsed state', async () => {
      await createComponent(0, makeInput([makeCase(0, 10)]));
      component.toggleCollapse();
      expect(component.isCollapsed).toBeFalse();
      component.toggleCollapse();
      expect(component.isCollapsed).toBeTrue();
    });

    it('focusField pushes the field name to the service', async () => {
      await createComponent(0, makeInput([makeCase(0, 10)]));
      component.focusField('upperBound');
      expect(weatherBinsService.currentField.getValue()).toBe('upperBound');
    });

    it('save for the Y parameter saves the input data with settings', async () => {
      const input = makeInput([makeCase(0, 10)]);
      await createComponent(0, input);
      component.save(input.cases[0], 0);
      expect(weatherBinsService.save).toHaveBeenCalledWith(input, MOCK_SETTINGS);
    });

    it('save for the X parameter copies the bin into every case at the given index and saves', async () => {
      const input = makeInput([
        makeCase(0, 10, [makeCaseParameter(0, 50), makeCaseParameter(50, 100)]),
        makeCase(10, 20, [makeCaseParameter(0, 50), makeCaseParameter(50, 100)]),
      ]);
      await createComponent(1, input);
      const updated = makeCaseParameter(55, 100);
      component.save(updated, 1);
      expect(input.cases[0].caseParameters[1]).toBe(updated);
      expect(input.cases[1].caseParameters[1]).toBe(updated);
      expect(weatherBinsService.save).toHaveBeenCalledWith(input, MOCK_SETTINGS);
    });
  });

  describe('template visibility', () => {
    it('shows the right chevron and no bins while collapsed', async () => {
      await createComponent(0, makeInput([makeCase(0, 10)]));
      expect(query('.fa-chevron-right')).not.toBeNull();
      expect(query('.fa-chevron-down')).toBeNull();
      expect(query('input[id^="lowerBound"]')).toBeNull();
    });

    it('shows the down chevron and one row per bin when expanded', async () => {
      await createComponent(0, makeInput([makeCase(0, 10), makeCase(10, 20)]));
      expand();
      expect(query('.fa-chevron-down')).not.toBeNull();
      expect(query('.fa-chevron-right')).toBeNull();
      expect(queryAll('input[id^="lowerBound"]').length).toBe(2);
      expect(queryAll('input[id^="upperBound"]').length).toBe(2);
      expect(query('#lowerBound1')).not.toBeNull();
    });

    it('shows no bins when expanded but there are no bins', async () => {
      await createComponent(1, makeInput([]));
      expand();
      expect(query('.fa-chevron-down')).not.toBeNull();
      expect(query('input[id^="lowerBound"]')).toBeNull();
    });

    it('shows no warnings when bins have no warnings', async () => {
      await createComponent(0, makeInput([makeCase(0, 10)]));
      expand();
      expect(query('.alert')).toBeNull();
    });

    const lowerCases: Array<{ name: string, warnings: BoundWarnings, cssClass: string, text: string }> = [
      { name: 'required', warnings: { requiredWarning: true }, cssClass: 'alert-danger', text: 'Value required' },
      { name: 'previous upper bound', warnings: { prevUpperBound: 7 }, cssClass: 'alert-warning', text: 'Value should not be less than the upper bound of the previous bin: 7' },
      { name: 'less than', warnings: { lessThan: 3 }, cssClass: 'alert-warning', text: 'Value should not be greater than the upper bound: 3' },
    ];
    lowerCases.forEach(({ name, warnings, cssClass, text }) => {
      it(`shows only the lower bound ${name} warning`, async () => {
        await createComponent(0, makeInput([makeCase(0, 10, [], { lowerBoundWarnings: warnings })]));
        expand();
        const alerts = queryAll('.alert');
        expect(alerts.length).toBe(1);
        expect(alerts[0].classList).toContain(cssClass);
        expect(alerts[0].textContent).toContain(text);
      });
    });

    const upperCases: Array<{ name: string, warnings: BoundWarnings, cssClass: string, text: string }> = [
      { name: 'required', warnings: { requiredWarning: true }, cssClass: 'alert-danger', text: 'Value required' },
      { name: 'next lower bound', warnings: { nextLowerBound: 8 }, cssClass: 'alert-warning', text: 'Value should not be greater than the lower bound of next bin: 8' },
      { name: 'greater than', warnings: { greaterThan: 4 }, cssClass: 'alert-warning', text: 'Value should be greater than lower bound: 4' },
    ];
    upperCases.forEach(({ name, warnings, cssClass, text }) => {
      it(`shows only the upper bound ${name} warning`, async () => {
        await createComponent(0, makeInput([makeCase(0, 10, [], { upperBoundWarnings: warnings })]));
        expand();
        const alerts = queryAll('.alert');
        expect(alerts.length).toBe(1);
        expect(alerts[0].classList).toContain(cssClass);
        expect(alerts[0].textContent).toContain(text);
      });
    });

    it('shows no lower bound alerts when the warnings object has no flags set', async () => {
      await createComponent(0, makeInput([makeCase(0, 10, [], { lowerBoundWarnings: {}, upperBoundWarnings: {} })]));
      expand();
      expect(query('.alert')).toBeNull();
    });
  });

  describe('bin list tracking', () => {
    it('keeps the remaining bin row DOM node when the first bin is removed', async () => {
      const input = makeInput([makeCase(0, 10), makeCase(10, 20)]);
      await createComponent(0, input);
      expand();
      const secondRow = queryAll('input[id^="lowerBound"]')[1].closest('.d-lg-flex');
      input.cases.splice(0, 1);
      weatherBinsService.inputData.next({ ...input, cases: [...input.cases] });
      fixture.detectChanges();
      const rows = queryAll('input[id^="lowerBound"]');
      expect(rows.length).toBe(1);
      expect(rows[0].closest('.d-lg-flex')).toBe(secondRow);
    });
  });

  describe('destroy', () => {
    it('stops updating bins after destroy', async () => {
      const input = makeInput([makeCase(0, 10)]);
      await createComponent(0, input);
      fixture.destroy();
      weatherBinsService.inputData.next(makeInput([makeCase(0, 5), makeCase(5, 10)]));
      expect(component.parameterBins).toBe(input.cases);
    });
  });
});
