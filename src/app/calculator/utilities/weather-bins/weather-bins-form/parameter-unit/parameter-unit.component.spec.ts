import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ParameterUnitComponent } from './parameter-unit.component';
import { Settings } from '../../../../../shared/models/settings';

const IMPERIAL = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC = { unitsOfMeasure: 'Metric' } as Settings;

describe('ParameterUnitComponent', () => {
  let fixture: ComponentFixture<ParameterUnitComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ParameterUnitComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ParameterUnitComponent);
  });

  function render(parameter: string, settings: Settings): string {
    fixture.componentRef.setInput('parameter', parameter);
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
    return fixture.nativeElement.textContent.trim();
  }

  describe('template rendering', () => {
    const cases: Array<{ parameter: string, imperial: string, metric: string }> = [
      { parameter: 'Dry-bulb (C)', imperial: '℉', metric: '℃' },
      { parameter: 'Wet Bulb (C)', imperial: '℉', metric: '℃' },
      { parameter: 'Dew-point (C)', imperial: '℉', metric: '℃' },
      { parameter: 'RHum (%)', imperial: '%', metric: '%' },
      { parameter: 'Wdir (degrees)', imperial: 'degrees', metric: 'degrees' },
      { parameter: 'Wspd (m/s)', imperial: 'ft/s', metric: 'm/s' },
      { parameter: 'Pressure (mbar)', imperial: 'in Hg', metric: 'mbar' },
      { parameter: 'Lprecip depth (mm)', imperial: 'in', metric: 'mm' },
    ];

    cases.forEach(({ parameter, imperial, metric }) => {
      it(`renders "${imperial}" for ${parameter} in imperial units`, () => {
        expect(render(parameter, IMPERIAL)).toBe(imperial);
      });

      it(`renders "${metric}" for ${parameter} in metric units`, () => {
        expect(render(parameter, METRIC)).toBe(metric);
      });
    });

    it('renders nothing for an unknown parameter', () => {
      expect(render('Unknown', IMPERIAL)).toBe('');
    });

    it('updates the unit when the parameter changes', () => {
      render('RHum (%)', IMPERIAL);
      expect(render('Wspd (m/s)', IMPERIAL)).toBe('ft/s');
    });

    it('updates the unit when the unit system changes', () => {
      render('Pressure (mbar)', IMPERIAL);
      expect(render('Pressure (mbar)', METRIC)).toBe('mbar');
    });
  });
});
