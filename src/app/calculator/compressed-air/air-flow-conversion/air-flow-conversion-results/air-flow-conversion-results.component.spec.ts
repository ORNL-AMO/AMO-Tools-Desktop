import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AirFlowConversionResultsComponent } from './air-flow-conversion-results.component';
import { AirFlowConversionService } from '../air-flow-conversion.service';
import { AirFlowConversionOutput } from '../../../../shared/models/compressed-air/compressed-air';
import { Settings } from '../../../../shared/models/settings';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('AirFlowConversionResultsComponent', () => {
  let component: AirFlowConversionResultsComponent;
  let fixture: ComponentFixture<AirFlowConversionResultsComponent>;
  let outputSubject: BehaviorSubject<AirFlowConversionOutput>;

  function resultRows(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.col-12.text-right')).map((row: HTMLElement) => {
      return normalize(row.querySelector('span.col-6').textContent);
    });
  }

  function createComponent(output: AirFlowConversionOutput, settings: Settings = IMPERIAL_SETTINGS): void {
    outputSubject.next(output);
    fixture = TestBed.createComponent(AirFlowConversionResultsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    outputSubject = new BehaviorSubject<AirFlowConversionOutput>(undefined);
    const service: Partial<AirFlowConversionService> = { airFlowConversionOutput: outputSubject };
    await TestBed.configureTestingModule({
      declarations: [AirFlowConversionResultsComponent],
      providers: [{ provide: AirFlowConversionService, useValue: service }],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
  });

  describe('initialization', () => {
    it('assigns the output from the service', () => {
      const output = { acfm: 100, scfm: undefined };
      createComponent(output);
      expect(component.airFlowConversionOutput).toBe(output);
    });
  });

  describe('template visibility', () => {
    const cases: Array<{ name: string, output: AirFlowConversionOutput, settings: Settings, rows: Array<string> }> = [
      { name: 'acfm only (imperial)', output: { acfm: 123.456, scfm: undefined }, settings: IMPERIAL_SETTINGS, rows: ['123.46 acfm'] },
      { name: 'acfm only (metric)', output: { acfm: 123.456, scfm: undefined }, settings: METRIC_SETTINGS, rows: ['123.46 m3/min'] },
      { name: 'scfm only (imperial)', output: { acfm: undefined, scfm: 98.7 }, settings: IMPERIAL_SETTINGS, rows: ['98.7 scfm'] },
      { name: 'scfm only (metric)', output: { acfm: undefined, scfm: 98.7 }, settings: METRIC_SETTINGS, rows: ['98.7 Nm3/min'] },
      { name: 'both values', output: { acfm: 10, scfm: 20 }, settings: IMPERIAL_SETTINGS, rows: ['10 acfm', '20 scfm'] },
      { name: 'neither value', output: { acfm: 0, scfm: 0 }, settings: IMPERIAL_SETTINGS, rows: ['— —'] },
    ];

    cases.forEach(c => {
      it(`renders ${c.name}`, () => {
        createComponent(c.output, c.settings);
        expect(resultRows()).toEqual(c.rows);
      });
    });

    it('updates the rendered result when the service output changes', () => {
      createComponent({ acfm: 10, scfm: undefined });
      outputSubject.next({ acfm: undefined, scfm: 55 });
      fixture.detectChanges();
      expect(resultRows()).toEqual(['55 scfm']);
    });
  });

  describe('destroy', () => {
    it('stops receiving output after destroy', () => {
      const initial = { acfm: 10, scfm: undefined };
      createComponent(initial);
      fixture.destroy();
      outputSubject.next({ acfm: 99, scfm: undefined });
      expect(component.airFlowConversionOutput).toBe(initial);
    });
  });
});
