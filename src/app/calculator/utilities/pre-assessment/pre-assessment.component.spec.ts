import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { PreAssessmentComponent } from './pre-assessment.component';
import { PreAssessmentService } from './pre-assessment.service';
import { SettingsDbService } from '../../../indexedDb/settings-db.service';
import { CalculatorDbService } from '../../../indexedDb/calculator-db.service';
import { DirectoryDashboardService } from '../../../dashboard/directory-dashboard/directory-dashboard.service';
import { AnalyticsService } from '../../../shared/analytics/analytics.service';
import { Settings } from '../../../shared/models/settings';
import { Calculator } from '../../../shared/models/calculators';

function makeSettings(): Settings {
  return { unitsOfMeasure: 'Imperial' } as Settings;
}

interface SetupOptions {
  inputs?: { [key: string]: any };
  defaultPanelTab?: string;
  standaloneInputData?: Array<any>;
}

describe('PreAssessmentComponent', () => {
  let component: PreAssessmentComponent;
  let fixture: ComponentFixture<PreAssessmentComponent>;
  let preAssessmentService: jasmine.SpyObj<PreAssessmentService>;
  let settingsDbService: jasmine.SpyObj<SettingsDbService>;
  let calculatorDbService: jasmine.SpyObj<CalculatorDbService>;
  let analyticsSpy: jasmine.SpyObj<AnalyticsService>;

  async function setup(options: SetupOptions = {}) {
    preAssessmentService = jasmine.createSpyObj('PreAssessmentService', ['generateExample']);
    preAssessmentService.standaloneInputData = options.standaloneInputData;
    preAssessmentService.generateExample.and.returnValue([
      { name: 'Example A', type: 'Metered', settings: makeSettings(), collapsed: false, collapsedState: 'open' },
      { name: 'Example B', type: 'Designed', settings: makeSettings(), collapsed: false, collapsedState: 'open' },
    ]);
    settingsDbService = jasmine.createSpyObj('SettingsDbService', ['getByDirectoryId']);
    settingsDbService.globalSettings = { ...makeSettings(), defaultPanelTab: options.defaultPanelTab } as Settings;
    settingsDbService.getByDirectoryId.and.returnValue(makeSettings());
    calculatorDbService = jasmine.createSpyObj('CalculatorDbService', ['saveAssessmentCalculator', 'getByAssessmentId']);
    calculatorDbService.saveAssessmentCalculator.and.returnValue(Promise.resolve());
    analyticsSpy = jasmine.createSpyObj('AnalyticsService', ['sendEvent']);

    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [PreAssessmentComponent],
      providers: [
        { provide: PreAssessmentService, useValue: preAssessmentService },
        { provide: SettingsDbService, useValue: settingsDbService },
        { provide: CalculatorDbService, useValue: calculatorDbService },
        { provide: DirectoryDashboardService, useValue: { selectedDirectoryId: new BehaviorSubject<number>(1) } as Partial<DirectoryDashboardService> },
        { provide: AnalyticsService, useValue: analyticsSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PreAssessmentComponent);
    component = fixture.componentInstance;
    Object.entries(options.inputs || {}).forEach(([k, v]) => fixture.componentRef.setInput(k, v));
    fixture.detectChanges();
  }

  const q = (sel: string) => fixture.nativeElement.querySelector(sel);
  const qa = (sel: string): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll(sel));
  const formRows = () => qa('app-pre-assessment-form');

  describe('initialization', () => {
    it('sends the analytics event and uses global settings standalone', async () => {
      await setup();
      expect(analyticsSpy.sendEvent).toHaveBeenCalledWith('calculator-UTIL-pre-assessment');
      expect(component.settings).toBe(settingsDbService.globalSettings);
    });

    it('creates one default unit standalone', async () => {
      await setup();
      expect(component.preAssessments.length).toBe(1);
      expect(component.preAssessments[0].name).toBe('Unit 1');
    });

    it('restores standalone input data from the service', async () => {
      const saved = [{ name: 'Saved', type: 'Metered', settings: makeSettings() }];
      await setup({ standaloneInputData: saved });
      expect(component.preAssessments).toBe(saved as any);
    });

    it('uses settings for the selected directory in a modal', async () => {
      await setup({ inputs: { inModal: true, calculator: { name: 'calc', type: 'furnace' } } });
      expect(settingsDbService.getByDirectoryId).toHaveBeenCalledWith(1);
    });

    it('applies the default panel tab from global settings', async () => {
      await setup({ defaultPanelTab: 'help' });
      expect(component.tabSelect).toBe('help');
    });
  });

  describe('template visibility: name prompt', () => {
    it('shows the form panel and hides the name prompt when the calculator has a name', async () => {
      await setup({ inputs: { inModal: true, calculator: { name: 'calc', type: 'furnace' } as Calculator } });
      expect(q('.assessment-name')).toBeNull();
      expect(formRows().length).toBe(1);
    });

    it('shows the name prompt and hides the form panel when the calculator has no name', async () => {
      await setup({ inputs: { inModal: true, calculator: { type: 'furnace' } as Calculator } });
      expect(q('.assessment-name')).not.toBeNull();
      expect(q('.submit-btn')).not.toBeNull();
      expect(formRows().length).toBe(0);
      expect(q('.click-link')).toBeNull();
    });

    it('setName hides the name prompt and shows the form panel', async () => {
      await setup({ inputs: { inModal: true, calculator: { type: 'furnace' } as Calculator } });
      component.setName();
      fixture.detectChanges();
      expect(q('.assessment-name')).toBeNull();
      expect(formRows().length).toBe(1);
    });
  });

  describe('template visibility: modal vs standalone', () => {
    it('shows the type toggles and hides reset/example buttons in a modal', async () => {
      await setup({ inputs: { inModal: true, calculator: { name: 'calc', type: 'furnace' } as Calculator } });
      const toggles = qa('.toggle-btn').map(b => b.textContent.trim());
      expect(toggles).toEqual(['Furnace', 'Pump', 'Fan']);
      expect(qa('.btn-form').length).toBe(0);
    });

    it('hides the type toggles and shows reset/example buttons standalone', async () => {
      await setup();
      expect(qa('.toggle-btn').length).toBe(0);
      expect(qa('.btn-form').map(b => b.textContent.trim())).toEqual(['Reset Data', 'Generate Example']);
    });
  });

  describe('template visibility: add unit', () => {
    beforeEach(async () => await setup());

    it('shows +Add Unit while under 20 units', () => {
      expect(q('.click-link').textContent.trim()).toBe('+Add Unit');
    });

    it('hides +Add Unit at 20 units', () => {
      for (let i = 0; i < 19; i++) {
        component.addPreAssessment();
      }
      fixture.detectChanges();
      expect(component.preAssessments.length).toBe(20);
      expect(q('.click-link')).toBeNull();
    });
  });

  describe('template: unit list', () => {
    beforeEach(async () => await setup());

    it('renders one form per unit, newest first', () => {
      component.addPreAssessment();
      fixture.detectChanges();
      const rows = formRows();
      expect(rows.length).toBe(2);
      expect((rows[0] as any).assessment.name).toBe('Unit 2');
      expect((rows[1] as any).assessment.name).toBe('Unit 1');
    });

    it('deletePreAssessment removes the unit and recalculates', () => {
      component.addPreAssessment();
      fixture.detectChanges();
      const toggle = component.toggleCalculate;
      component.deletePreAssessment(component.preAssessments[0], 0);
      fixture.detectChanges();
      expect(formRows().length).toBe(1);
      expect(component.toggleCalculate).toBe(!toggle);
    });

    it('keeps the remaining unit form DOM node after deleting the first unit (identity tracking)', () => {
      component.addPreAssessment();
      fixture.detectChanges();
      const secondRow = formRows()[1];
      const secondAssessment = component.preAssessments[1];
      component.deletePreAssessment(component.preAssessments[0], 0);
      fixture.detectChanges();
      const rows = formRows();
      expect(rows.length).toBe(1);
      expect(rows[0]).toBe(secondRow);
      expect((rows[0] as any).assessment).toBe(secondAssessment);
    });

    it('btnResetData resets to a single Unit 1', () => {
      component.addPreAssessment();
      component.btnResetData();
      fixture.detectChanges();
      expect(formRows().length).toBe(1);
      expect((formRows()[0] as any).assessment.name).toBe('Unit 1');
    });

    it('btnGenerateExample renders the example units', () => {
      component.btnGenerateExample();
      fixture.detectChanges();
      expect(preAssessmentService.generateExample).toHaveBeenCalled();
      expect(formRows().map(r => (r as any).assessment.name)).toEqual(['Example A', 'Example B']);
    });

    it('collapsePreAssessment toggles collapsed state', () => {
      const a = component.preAssessments[0];
      component.collapsePreAssessment(a);
      expect(a.collapsed).toBeTrue();
      expect(a.collapsedState).toBe('closed');
      component.collapsePreAssessment(a);
      expect(a.collapsedState).toBe('open');
    });
  });

  describe('template visibility: results/help tabs', () => {
    beforeEach(async () => await setup());

    it('shows the graph and hides help on the results tab', () => {
      expect(q('app-pre-assessment-graph')).not.toBeNull();
      expect(q('app-pre-assessment-help')).toBeNull();
    });

    it('shows help and hides the graph on the help tab', () => {
      component.setTab('help');
      fixture.detectChanges();
      expect(q('app-pre-assessment-help')).not.toBeNull();
      expect(q('app-pre-assessment-graph')).toBeNull();
    });

    it('passes the current field and assessment type to help', () => {
      component.setTab('help');
      component.setCurrentField('kwRating');
      component.setAssessmentType('Designed');
      fixture.detectChanges();
      const help = q('app-pre-assessment-help') as any;
      expect(help.currentField).toBe('kwRating');
      expect(help.currentAssessmentType).toBe('Designed');
    });
  });

  describe('calculator mode', () => {
    it('setType updates the calculator type', async () => {
      await setup({ inputs: { inModal: true, calculator: { name: 'calc', type: 'furnace' } as Calculator } });
      component.setType('pump');
      expect(component.calculator.type).toBe('pump');
      expect(component.preAssessments[0].settings.energySourceType).toBe('Electricity');
    });

    it('saves the calculator on calculate when in an assessment', async () => {
      await setup({ inputs: { inModal: false, inAssessment: true, assessment: { id: 7 }, calculator: { name: 'calc', type: 'furnace' } as Calculator } });
      calculatorDbService.saveAssessmentCalculator.calls.reset();
      await component.calculate();
      expect(calculatorDbService.saveAssessmentCalculator).toHaveBeenCalledWith(jasmine.objectContaining({ id: 7 }), component.calculator);
    });
  });

  describe('destroy', () => {
    it('stores standalone data on the service', async () => {
      await setup();
      const data = component.preAssessments;
      fixture.destroy();
      expect(preAssessmentService.standaloneInputData).toBe(data);
    });

    it('does not store data when in a modal', async () => {
      await setup({ inputs: { inModal: true, calculator: { name: 'calc', type: 'furnace' } as Calculator } });
      fixture.destroy();
      expect(preAssessmentService.standaloneInputData).toBeUndefined();
    });
  });
});
