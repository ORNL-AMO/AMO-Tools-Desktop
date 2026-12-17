import { TestBed } from '@angular/core/testing';
import { AssessmentService } from './assessment.service';
import { DashboardService } from './dashboard.service';
import { AssessmentCo2SavingsService } from '../shared/assessment-co2-savings/assessment-co2-savings.service';
import { Assessment } from '../shared/models/assessment';
import { PSAT } from '../shared/models/psat';
import { SSMT } from '../shared/models/steam/ssmt';
import { TreasureHunt } from '../shared/models/treasure-hunt';
import { ClassicViewChoiceService } from '../process-heating-assessment/services/classic-view-choice.service';
import { PhastModuleChoice } from '../process-heating-assessment/services/legacy-phast-assessment.util';

describe('AssessmentService', () => {
  let service: AssessmentService;
  let dashboardServiceSpy: jasmine.SpyObj<DashboardService>;
  let remembered: PhastModuleChoice | undefined;

  beforeEach(() => {
    remembered = undefined;
    dashboardServiceSpy = jasmine.createSpyObj('DashboardService', ['navigateWithSidebarOptions']);
    TestBed.configureTestingModule({
      providers: [
        AssessmentService,
        { provide: DashboardService, useValue: dashboardServiceSpy },
        { provide: AssessmentCo2SavingsService, useValue: {} },
      ],
    });
    spyOn(TestBed.inject(ClassicViewChoiceService), 'rememberedModule').and.callFake(() => remembered);
    service = TestBed.inject(AssessmentService);
  });

  describe('goToAssessment for PHAST', () => {
    const legacyCopyFingerprint = { phast: 'phast-hash', exploreFlags: 'flags-hash' };

    function buildPhastAssessment(modifications: object[]): Assessment {
      return { id: 1, type: 'PHAST', phast: { setupDone: true, modifications } } as unknown as Assessment;
    }

    it('opens the module the user chose for the assessment when the caller names none', () => {
      remembered = 'phast';

      service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' }, scenarioOverrides: {}, legacyCopyFingerprint }]), 'baseline');

      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/phast/1', { shouldCollapse: true });
    });

    it('opens the module the caller names over the one the user chose before', () => {
      remembered = 'phast';

      service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' } }]), 'baseline', undefined, 'process-heating');

      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
    });

    it('opens Process Heating when Classic View cannot open the assessment, even if the user chose it before', () => {
      remembered = 'phast';

      service.goToAssessment(buildPhastAssessment([{ id: 'm1', scenarioOverrides: {} }]), 'baseline');

      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
    });

    it('opens a legacy assessment Process Heating has not saved in Process Heating when the user chose no module', () => {
      service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' } }]), 'baseline');

      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
    });

    it('opens a Process Heating assessment with a modification created in the rebuild in the rebuild', () => {
      service.goToAssessment(buildPhastAssessment([{ id: 'm1', scenarioOverrides: {} }]), 'baseline');

      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
    });

    it('opens the rebuild when asked to, whatever the saved data', () => {
      service.goToAssessment(buildPhastAssessment([]), 'baseline', undefined, 'process-heating');

      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
    });

    it('opens a legacy assessment Process Heating has saved in Process Heating', () => {
      service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Stale' }, scenarioOverrides: {} }]), 'baseline');

      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
    });

    it('opens an assessment Process Heating saved with a current legacy copy in the legacy module when asked to', () => {
      service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' }, scenarioOverrides: {}, legacyCopyFingerprint }]), 'baseline', undefined, 'phast');

      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/phast/1', { shouldCollapse: true });
    });

    it('opens an assessment Process Heating saved before keeping the legacy copy current in Process Heating, even when asked for the legacy module', () => {
      service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Stale' }, scenarioOverrides: {} }]), 'baseline', undefined, 'phast');

      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
    });

    it('opens the Process Heating view matching the requested tab', () => {
      const assessment = buildPhastAssessment([{ id: 'm1', scenarioOverrides: {} }]);

      service.goToAssessment(assessment, 'assessment');
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1/assessment', { shouldCollapse: true });

      service.goToAssessment(assessment, 'report');
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1/report', { shouldCollapse: true });
    });

    it('opens the Process Heating Assessment view for a set-up assessment when no tab is requested', () => {
      service.goToAssessment(buildPhastAssessment([{ id: 'm1', scenarioOverrides: {} }]));

      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1/assessment', { shouldCollapse: true });
    });
  });

  describe('goToAssessment for PSAT', () => {
    function makePsatAssessment(setupDone: boolean, isExample?: boolean): Assessment {
      return { id: 3, name: 'Pump', type: 'PSAT', isExample, psat: { setupDone } as PSAT };
    }

    it('opens the baseline tab when setup is not done', () => {
      service.goToAssessment(makePsatAssessment(false));
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/psat/3/baseline', { shouldCollapse: true });
    });

    it('opens the assessment tab when setup is done and no tab is given', () => {
      service.goToAssessment(makePsatAssessment(true));
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/psat/3/assessment', { shouldCollapse: true });
    });

    it('opens the baseline tab for an example assessment', () => {
      service.goToAssessment(makePsatAssessment(true, true));
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/psat/3/baseline', { shouldCollapse: true });
    });

    it('opens the requested tab', () => {
      service.goToAssessment(makePsatAssessment(true), 'report');
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/psat/3/report', { shouldCollapse: true });
    });
  });

  describe('goToAssessment for SSMT', () => {
    function makeSsmtAssessment(setupDone: boolean, isExample: boolean = false): Assessment {
      return { id: 3, type: 'SSMT', isExample, ssmt: { setupDone } as SSMT } as Assessment;
    }

    it('opens baseline when setup is not done', () => {
      service.goToAssessment(makeSsmtAssessment(false));
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/ssmt/3/baseline', { shouldCollapse: true });
    });

    it('opens assessment when setup is done', () => {
      service.goToAssessment(makeSsmtAssessment(true));
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/ssmt/3/assessment', { shouldCollapse: true });
    });

    it('opens baseline for a completed example assessment', () => {
      service.goToAssessment(makeSsmtAssessment(true, true));
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/ssmt/3/baseline', { shouldCollapse: true });
    });

    it('opens the explicitly requested main tab', () => {
      service.goToAssessment(makeSsmtAssessment(true), 'report');
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/ssmt/3/report', { shouldCollapse: true });
    });
  });

  describe('goToAssessment for Treasure Hunt', () => {
    function makeTreasureHuntAssessment(setupDone: boolean): Assessment {
      return { id: 5, name: 'Hunt', type: 'TreasureHunt', treasureHunt: { setupDone } as TreasureHunt };
    }

    it('maps the generic assessment tab to the treasure chest', () => {
      service.goToAssessment(makeTreasureHuntAssessment(true), 'assessment');
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/treasure-hunt/5/treasure-chest', { shouldCollapse: true });
    });

    it('keeps other requested tabs', () => {
      service.goToAssessment(makeTreasureHuntAssessment(true), 'report');
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/treasure-hunt/5/report', { shouldCollapse: true });
    });

    it('opens baseline when setup is not done', () => {
      service.goToAssessment(makeTreasureHuntAssessment(false));
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/treasure-hunt/5/baseline', { shouldCollapse: true });
    });

    it('opens the treasure chest when setup is done and no tab is given', () => {
      service.goToAssessment(makeTreasureHuntAssessment(true));
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/treasure-hunt/5/treasure-chest', { shouldCollapse: true });
    });
  });

  describe('goToAssessment for Water', () => {
    const waterAssessment: Assessment = { id: 8, name: 'Water', type: 'Water' };

    it('opens baseline when no tab is given', () => {
      service.goToAssessment(waterAssessment);
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/water/8/baseline', { shouldCollapse: true });
    });

    it('opens the requested report tab', () => {
      service.goToAssessment(waterAssessment, 'report');
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/water/8/report', { shouldCollapse: true });
    });

    it('opens the diagram tab with the diagram id when known', () => {
      service.goToAssessment({ ...waterAssessment, diagramId: 12 }, 'diagram');
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/water/8/diagram/12', { shouldCollapse: true });
    });

    it('opens bare diagram when the diagram id is not known', () => {
      service.goToAssessment(waterAssessment, 'diagram');
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/water/8/diagram', { shouldCollapse: true });
    });

    it('falls back to baseline for the unrouted assessment tab', () => {
      service.goToAssessment(waterAssessment, 'assessment');
      expect(dashboardServiceSpy.navigateWithSidebarOptions).toHaveBeenCalledWith('/water/8/baseline', { shouldCollapse: true });
    });
  });
});
