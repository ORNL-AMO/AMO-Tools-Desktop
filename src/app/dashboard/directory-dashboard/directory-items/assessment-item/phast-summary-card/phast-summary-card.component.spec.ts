import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ModalModule } from 'ngx-bootstrap/modal';
import { ExecutiveSummary, PHAST } from '../../../../../shared/models/phast/phast';
import { Settings } from '../../../../../shared/models/settings';
import { ExecutiveSummaryService } from '../../../../../phast/phast-report/executive-summary.service';
import { SettingsDbService } from '../../../../../indexedDb/settings-db.service';
import { AssessmentService } from '../../../../assessment.service';
import { PhastSummaryCardComponent } from './phast-summary-card.component';
import { buildRebuiltAssessment } from '../../../../../process-heating-assessment/services/rebuilt-assessment.fixture';
import { ProcessHeatingModification } from '../../../../../process-heating-assessment/models/modification';
import { ClassicViewChoiceService } from '../../../../../process-heating-assessment/services/classic-view-choice.service';
import { PhastModuleChoice } from '../../../../../process-heating-assessment/services/legacy-phast-assessment.util';
import { Assessment } from '../../../../../shared/models/assessment';

describe('PhastSummaryCardComponent', () => {
  let component: PhastSummaryCardComponent;
  let executiveSummaryService: jasmine.SpyObj<ExecutiveSummaryService>;
  let settingsDbService: jasmine.SpyObj<SettingsDbService>;
  let assessmentService: jasmine.SpyObj<AssessmentService>;
  let classicViewChoiceService: jasmine.SpyObj<ClassicViewChoiceService>;

  beforeEach(() => {
    assessmentService = jasmine.createSpyObj<AssessmentService>('AssessmentService', ['goToAssessment']);
    classicViewChoiceService = jasmine.createSpyObj<ClassicViewChoiceService>('ClassicViewChoiceService', ['rememberedModule', 'rememberModule', 'moduleFor']);
    classicViewChoiceService.moduleFor.and.callFake((assessment, override) =>
      ClassicViewChoiceService.prototype.moduleFor.call(classicViewChoiceService, assessment, override));
    executiveSummaryService = jasmine.createSpyObj<ExecutiveSummaryService>('ExecutiveSummaryService', ['getSummary']);
    executiveSummaryService.getSummary.and.returnValue({ annualCostSavings: 10 } as ExecutiveSummary);
    settingsDbService = jasmine.createSpyObj<SettingsDbService>('SettingsDbService', ['getByAssessmentId']);
    settingsDbService.getByAssessmentId.and.returnValue({ energySourceType: 'Fuel' } as Settings);
    TestBed.configureTestingModule({
      imports: [ModalModule.forRoot()],
      declarations: [PhastSummaryCardComponent],
      providers: [
        { provide: ExecutiveSummaryService, useValue: executiveSummaryService },
        { provide: SettingsDbService, useValue: settingsDbService },
        { provide: AssessmentService, useValue: assessmentService },
        { provide: ClassicViewChoiceService, useValue: classicViewChoiceService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    component = TestBed.createComponent(PhastSummaryCardComponent).componentInstance;
  });

  describe('initialization', () => {
    it('summarizes the legacy-shaped copy, without Auxiliary Power, and leaves the saved assessment unchanged', () => {
      const assessment = buildRebuiltAssessment();
      component.assessment = assessment;

      component.ngOnInit();

      const [baselinePhast] = executiveSummaryService.getSummary.calls.argsFor(0);
      const [modificationPhast] = executiveSummaryService.getSummary.calls.argsFor(1);
      expect(baselinePhast.losses.auxiliaryPowerLosses).toBeUndefined();
      expect(modificationPhast.name).toBe('Mod 1');
      expect(component.legacyAssessment.phast).toBe(baselinePhast as PHAST);
      expect(component.numMods).toBe(1);
      expect(assessment.phast.modifications[0].phast).toBeUndefined();
    });

    it('summarizes a modification on another energy source with its own energy source', () => {
      const assessment = buildRebuiltAssessment();
      const electric = { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' };
      (assessment.phast.modifications[0] as unknown as ProcessHeatingModification).energySource = electric;
      component.assessment = assessment;

      component.ngOnInit();

      const [, , modificationSettings] = executiveSummaryService.getSummary.calls.argsFor(1);
      expect(modificationSettings).toEqual(jasmine.objectContaining(electric));
      expect(component.numMods).toBe(1);
      expect(component.modResults).toEqual({ annualCostSavings: 10 } as ExecutiveSummary);
    });

    [
      { from: { energySourceType: 'Electricity', furnaceType: 'Electric Arc Furnace (EAF)' }, to: { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared' } },
      { from: { energySourceType: 'Steam' }, to: { energySourceType: 'Electricity', furnaceType: 'Custom Electrotechnology' } },
    ].forEach(({ from, to }) => {
      it(`summarizes a ${to.furnaceType} modification under a ${from.furnaceType ?? from.energySourceType} baseline with its own energy source`, () => {
        settingsDbService.getByAssessmentId.and.returnValue(from as Settings);
        const assessment = buildRebuiltAssessment();
        (assessment.phast.modifications[0] as unknown as ProcessHeatingModification).energySource = to;
        component.assessment = assessment;

        component.ngOnInit();

        const [, , baselineSettings] = executiveSummaryService.getSummary.calls.argsFor(0);
        const [, , modificationSettings] = executiveSummaryService.getSummary.calls.argsFor(1);
        expect(baselineSettings).toEqual(jasmine.objectContaining(from));
        expect(modificationSettings).toEqual(jasmine.objectContaining(to));
      });
    });

    it('shows zero max energy savings as a single 0', () => {
      executiveSummaryService.getSummary.and.returnValue({ annualCostSavings: 10, annualEnergySavings: 0 } as ExecutiveSummary);
      settingsDbService.getByAssessmentId.and.returnValue({ energySourceType: 'Fuel', energyResultUnit: 'MMBtu' } as Settings);
      const fixture = TestBed.createComponent(PhastSummaryCardComponent);
      fixture.componentInstance.assessment = buildRebuiltAssessment();
      fixture.detectChanges();

      const row = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tr'))
        .find(tr => tr.textContent.includes('Max Energy Savings'));
      expect(row.querySelectorAll('td')[1].textContent.trim()).toBe('0 MMBtu');
    });

    it('does not summarize an assessment that is not set up', () => {
      const assessment = buildRebuiltAssessment();
      assessment.phast.setupDone = false;
      component.assessment = assessment;

      component.ngOnInit();

      expect(executiveSummaryService.getSummary).not.toHaveBeenCalled();
    });

    it('does not summarize a set-up assessment without a heat balance', () => {
      const assessment = buildRebuiltAssessment();
      delete assessment.phast.losses;
      component.assessment = assessment;

      component.ngOnInit();

      expect(component.setupDone).toBeFalse();
      expect(executiveSummaryService.getSummary).not.toHaveBeenCalled();
    });
  });

  describe('module links', () => {
    const legacyCopyFingerprint = { phast: 'phast-hash', exploreFlags: 'flags-hash' };

    function buildSyncedAssessment(): Assessment {
      const assessment = buildRebuiltAssessment();
      assessment.phast.modifications = [{ id: 'm1', phast: { name: 'Mod 1' }, scenarioOverrides: { name: 'Mod 1' }, legacyCopyFingerprint }] as never;
      return assessment;
    }

    function renderLinks(assessment: Assessment, remembered?: PhastModuleChoice): string[] {
      classicViewChoiceService.rememberedModule.and.returnValue(remembered);
      const fixture = TestBed.createComponent(PhastSummaryCardComponent);
      fixture.componentInstance.assessment = assessment;
      fixture.detectChanges();
      return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a')).map(link => link.textContent.trim());
    }

    it('offers Classic View for an assessment that opens in Process Heating', () => {
      const links = renderLinks(buildSyncedAssessment());

      expect(links).toContain('Open in Classic View');
      expect(links).not.toContain('Open in the new Process Heating');
    });

    it('offers Classic View for a legacy assessment Process Heating has not saved', () => {
      const legacyAssessment = buildRebuiltAssessment();
      legacyAssessment.phast.modifications = [{ id: 'm1', phast: { name: 'Mod 1' } }] as never;

      const links = renderLinks(legacyAssessment);

      expect(links).toContain('Open in Classic View');
      expect(links).not.toContain('Open in the new Process Heating');
    });

    it('offers Process Heating for an assessment the user chose Classic View for', () => {
      const links = renderLinks(buildSyncedAssessment(), 'phast');

      expect(links).toContain('Open in the new Process Heating');
      expect(links).not.toContain('Open in Classic View');
    });

    it('offers neither when Classic View cannot open the assessment', () => {
      const links = renderLinks(buildRebuiltAssessment());

      expect(links).not.toContain('Open in Classic View');
      expect(links).not.toContain('Open in the new Process Heating');
    });

    it('remembers the module the user opens', () => {
      const assessment = buildSyncedAssessment();
      component.assessment = assessment;

      component.openInModule('phast');
      expect(classicViewChoiceService.rememberModule).toHaveBeenCalledWith(1, 'phast');
      expect(assessmentService.goToAssessment).toHaveBeenCalledWith(assessment, 'baseline', undefined, 'phast');

      component.openInModule('process-heating');
      expect(classicViewChoiceService.rememberModule).toHaveBeenCalledWith(1, 'process-heating');
      expect(assessmentService.goToAssessment).toHaveBeenCalledWith(assessment, 'baseline', undefined, 'process-heating');
    });
  });
});
