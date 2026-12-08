import { NO_ERRORS_SCHEMA, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Settings } from '../../../shared/models/settings';
import { ProcessHeatingModification } from '../../models/modification';
import { PhastResults } from '../../models/phast';
import { ModificationService } from '../../services/modification.service';
import { ProcessHeatingAssessmentService } from '../../services/process-heating-assessment.service';
import { ProcessHeatingResultsService } from '../../services/process-heating-results.service';
import { ResultsKpiStripComponent } from './results-kpi-strip.component';

const MODIFICATION = { id: 'mod-1', scenarioOverrides: { name: 'Lower O2' } } as ProcessHeatingModification;

describe('ResultsKpiStripComponent', () => {
  let fixture: ComponentFixture<ResultsKpiStripComponent>;
  let results: WritableSignal<Record<string, number | undefined>>;
  let settings: WritableSignal<Settings>;

  const items = (): { label: string; value: string }[] =>
    Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.kpi-item')).map(item => ({
      label: item.querySelector('.kpi-label').textContent.trim(),
      value: item.querySelector('.kpi-value').textContent.replace(/\s+/g, ' ').trim(),
    }));

  beforeEach(() => {
    results = signal({ baseline: 300, 'mod-1': 250 });
    settings = signal({ energyResultUnit: 'MMBtu' } as Settings);
    TestBed.configureTestingModule({
      declarations: [ResultsKpiStripComponent],
      providers: [
        { provide: ProcessHeatingAssessmentService, useValue: { settingsSignal: settings } },
        {
          provide: ProcessHeatingResultsService,
          useValue: {
            scenarioResults: (scenario: string) => {
              const grossHeatInput = results()[scenario];
              return grossHeatInput == null ? undefined : { grossHeatInput } as PhastResults;
            },
          },
        },
        { provide: ModificationService, useValue: { modifications: signal([MODIFICATION]) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(ResultsKpiStripComponent);
  });

  describe('template', () => {
    it('shows only the baseline on Baseline steps', () => {
      fixture.detectChanges();

      expect(items()).toEqual([{ label: 'Baseline', value: '300.00 MMBtu/hr' }]);
    });

    it('shows the modification and the savings beside the baseline on the Assessment step', () => {
      fixture.componentRef.setInput('scenario', 'mod-1');
      fixture.detectChanges();

      expect(items()).toEqual([
        { label: 'Baseline', value: '300.00 MMBtu/hr' },
        { label: 'Lower O2', value: '250.00 MMBtu/hr' },
        { label: 'Savings', value: '50.00 MMBtu/hr' },
      ]);
      expect(fixture.nativeElement.querySelector('.kpi-saving')).not.toBeNull();
    });

    it('marks an increase over the baseline, and shows dashes for a result that is missing', () => {
      fixture.componentRef.setInput('scenario', 'mod-1');
      results.set({ baseline: 300, 'mod-1': 320 });
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.kpi-increase')).not.toBeNull();

      results.set({ baseline: 300, 'mod-1': undefined });
      fixture.detectChanges();

      expect(items()[2].value).toBe('— —');
    });
  });

  describe('output rendering', () => {
    it('updates when the results change', () => {
      fixture.detectChanges();
      results.set({ baseline: 280, 'mod-1': 250 });
      fixture.detectChanges();

      expect(items()[0].value).toBe('280.00 MMBtu/hr');
    });

    it('rounds to whole numbers for units the results table shows without decimals', () => {
      settings.set({ energyResultUnit: 'kJ' } as Settings);
      fixture.detectChanges();

      expect(items()[0].value).toBe('300 kJ/hr');
    });
  });
});
