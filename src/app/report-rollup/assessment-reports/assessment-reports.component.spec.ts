import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subscription } from 'rxjs';
import { Assessment } from '../../shared/models/assessment';
import { PSAT } from '../../shared/models/psat';
import { SSMT } from '../../shared/models/steam/ssmt';
import { TreasureHunt } from '../../shared/models/treasure-hunt';
import { DashboardService } from '../../dashboard/dashboard.service';
import { AssessmentService } from '../../dashboard/assessment.service';
import { AssessmentDbService } from '../../indexedDb/assessment-db.service';
import { ReportRollupService } from '../report-rollup.service';
import { PrintOptionsMenuService } from '../../shared/print-options-menu/print-options-menu.service';
import { PsatReportRollupService } from '../psat-report-rollup.service';
import { PhastReportRollupService } from '../phast-report-rollup.service';
import { FsatReportRollupService } from '../fsat-report-rollup.service';
import { SsmtReportRollupService } from '../ssmt-report-rollup.service';
import { TreasureHuntReportRollupService } from '../treasure-hunt-report-rollup.service';
import { WasteWaterReportRollupService } from '../waste-water-report-rollup.service';
import { CompressedAirReportRollupService } from '../compressed-air-report-rollup.service';
import { ReportSummaryGraphsService } from '../report-summary-graphs/report-summary-graphs.service';
import { AssessmentReportsComponent } from './assessment-reports.component';
import { ClassicViewChoiceService } from '../../process-heating-assessment/services/classic-view-choice.service';
import { PhastModuleChoice } from '../../process-heating-assessment/services/legacy-phast-assessment.util';

function buildPhastAssessment(modifications: object[]): Assessment {
  return { id: 1, type: 'PHAST', phast: { name: 'Baseline', modifications } } as unknown as Assessment;
}

describe('AssessmentReportsComponent', () => {
  let component: AssessmentReportsComponent;
  let dashboardService: jasmine.SpyObj<DashboardService>;
  let assessmentDbService: jasmine.SpyObj<AssessmentDbService>;
  let assessmentServiceSpy: jasmine.SpyObj<AssessmentService>;
  let remembered: PhastModuleChoice | undefined;

  beforeEach(() => {
    remembered = undefined;
    dashboardService = jasmine.createSpyObj<DashboardService>('DashboardService', ['navigateWithSidebarOptions']);
    assessmentDbService = jasmine.createSpyObj<AssessmentDbService>('AssessmentDbService', ['findById']);
    assessmentServiceSpy = jasmine.createSpyObj<AssessmentService>('AssessmentService', ['setStartingTab']);
    TestBed.configureTestingModule({
      declarations: [AssessmentReportsComponent],
      providers: [
        { provide: ReportRollupService, useValue: {} },
        { provide: PrintOptionsMenuService, useValue: {} },
        { provide: PsatReportRollupService, useValue: {} },
        { provide: PhastReportRollupService, useValue: {} },
        { provide: FsatReportRollupService, useValue: {} },
        { provide: SsmtReportRollupService, useValue: {} },
        { provide: TreasureHuntReportRollupService, useValue: {} },
        { provide: WasteWaterReportRollupService, useValue: {} },
        { provide: CompressedAirReportRollupService, useValue: {} },
        { provide: ReportSummaryGraphsService, useValue: {} },
        { provide: DashboardService, useValue: dashboardService },
        { provide: AssessmentDbService, useValue: assessmentDbService },
        { provide: AssessmentService, useValue: assessmentServiceSpy },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    spyOn(TestBed.inject(ClassicViewChoiceService), 'rememberedModule').and.callFake(() => remembered);
    component = TestBed.createComponent(AssessmentReportsComponent).componentInstance;
    // ngOnInit is never run here, so give ngOnDestroy the subscriptions it would have created.
    component.phastAssessmentsSub = new Subscription();
    component.fsatAssessmentsSub = new Subscription();
    component.psatAssessmentSub = new Subscription();
    component.ssmtAssessmentsSub = new Subscription();
    component.treasureHuntAssesmentsSub = new Subscription();
    component.rollupPrintOptionsSub = new Subscription();
    component.printViewSub = new Subscription();
    component.selectedCalcsSub = new Subscription();
    component.wasteWaterAssessmentsSub = new Subscription();
    component.compressedAirAssessmentsSub = new Subscription();
  });

  describe('goToAssessment for PHAST', () => {
    it('opens Process Heating from the saved assessment, not the converted copy the rollup holds', () => {
      const convertedCopy = buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' } }]);
      assessmentDbService.findById.and.returnValue(buildPhastAssessment([{ id: 'm1', scenarioOverrides: {} }]));

      component.goToAssessment(convertedCopy);

      expect(assessmentDbService.findById).toHaveBeenCalledWith(1);
      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
    });

    it('opens a legacy assessment Process Heating has not saved in Process Heating when the user chose no module', () => {
      const legacyAssessment = buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' } }]);
      assessmentDbService.findById.and.returnValue(legacyAssessment);

      component.goToAssessment(legacyAssessment);

      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
    });

    it('opens the module the user chose for the assessment', () => {
      const legacyCopyFingerprint = { phast: 'phast-hash', exploreFlags: 'flags-hash' };
      const savedByProcessHeating = buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' }, scenarioOverrides: {}, legacyCopyFingerprint }]);
      assessmentDbService.findById.and.returnValue(savedByProcessHeating);
      remembered = 'phast';

      component.goToAssessment(savedByProcessHeating);

      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/phast/1', { shouldCollapse: true });
    });

    it('resets the starting tab to baseline before opening Classic View', () => {
      const legacyCopyFingerprint = { phast: 'phast-hash', exploreFlags: 'flags-hash' };
      const savedByProcessHeating = buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' }, scenarioOverrides: {}, legacyCopyFingerprint }]);
      assessmentDbService.findById.and.returnValue(savedByProcessHeating);
      remembered = 'phast';

      component.goToAssessment(savedByProcessHeating);

      expect(assessmentServiceSpy.setStartingTab).toHaveBeenCalledWith('baseline');
      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/phast/1', { shouldCollapse: true });
    });
  });

  describe('goToAssessment for PSAT', () => {
    function makePsatAssessment(setupDone: boolean, isExample?: boolean): Assessment {
      return { id: 4, name: 'Pump', type: 'PSAT', isExample, psat: { setupDone } as PSAT };
    }

    it('opens the assessment tab when setup is done', () => {
      component.goToAssessment(makePsatAssessment(true));
      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/psat/4/assessment', { shouldCollapse: true });
    });

    it('opens the baseline tab when setup is not done', () => {
      component.goToAssessment(makePsatAssessment(false));
      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/psat/4/baseline', { shouldCollapse: true });
    });

    it('opens the baseline tab for an example assessment', () => {
      component.goToAssessment(makePsatAssessment(true, true));
      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/psat/4/baseline', { shouldCollapse: true });
    });
  });

  describe('goToAssessment for SSMT', () => {
    function makeSsmtAssessment(setupDone: boolean, isExample: boolean = false): Assessment {
      return { id: 3, type: 'SSMT', isExample, ssmt: { setupDone } as SSMT } as Assessment;
    }

    it('opens baseline when setup is not done', () => {
      component.goToAssessment(makeSsmtAssessment(false));
      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/ssmt/3/baseline', { shouldCollapse: true });
    });

    it('opens assessment when setup is done', () => {
      component.goToAssessment(makeSsmtAssessment(true));
      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/ssmt/3/assessment', { shouldCollapse: true });
    });

    it('opens baseline for a completed example assessment', () => {
      component.goToAssessment(makeSsmtAssessment(true, true));
      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/ssmt/3/baseline', { shouldCollapse: true });
    });
  });

  describe('goToAssessment for Treasure Hunt', () => {
    function makeTreasureHuntAssessment(setupDone: boolean, isExample: boolean = false): Assessment {
      return { id: 6, type: 'TreasureHunt', isExample, treasureHunt: { setupDone } as TreasureHunt } as Assessment;
    }

    it('opens baseline when setup is not done', () => {
      component.goToAssessment(makeTreasureHuntAssessment(false));
      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/treasure-hunt/6/baseline', { shouldCollapse: true });
    });

    it('opens the treasure chest when setup is done', () => {
      component.goToAssessment(makeTreasureHuntAssessment(true));
      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/treasure-hunt/6/treasure-chest', { shouldCollapse: true });
    });

    it('opens baseline for a completed example assessment', () => {
      component.goToAssessment(makeTreasureHuntAssessment(true, true));
      expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/treasure-hunt/6/baseline', { shouldCollapse: true });
    });
  });
});
