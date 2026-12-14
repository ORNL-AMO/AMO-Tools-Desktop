import { TestBed } from '@angular/core/testing';
import { Assessment } from '../shared/models/assessment';
import { AssessmentCo2SavingsService } from '../shared/assessment-co2-savings/assessment-co2-savings.service';
import { DashboardService } from './dashboard.service';
import { AssessmentService } from './assessment.service';
import { ClassicViewChoiceService } from '../process-heating-assessment/services/classic-view-choice.service';
import { PhastModuleChoice } from '../process-heating-assessment/services/legacy-phast-assessment.util';

function buildPhastAssessment(modifications: object[]): Assessment {
  return { id: 1, type: 'PHAST', phast: { setupDone: true, modifications } } as unknown as Assessment;
}

describe('AssessmentService.goToAssessment', () => {
  let service: AssessmentService;
  let dashboardService: jasmine.SpyObj<DashboardService>;
  let remembered: PhastModuleChoice | undefined;
  const legacyCopyFingerprint = { phast: 'phast-hash', exploreFlags: 'flags-hash' };

  beforeEach(() => {
    remembered = undefined;
    dashboardService = jasmine.createSpyObj<DashboardService>('DashboardService', ['navigateWithSidebarOptions']);
    const classicViewChoiceService = TestBed.inject(ClassicViewChoiceService);
    spyOn(classicViewChoiceService, 'rememberedModule').and.callFake(() => remembered);
    service = new AssessmentService(dashboardService, {} as AssessmentCo2SavingsService, classicViewChoiceService);
  });

  it('opens the module the user chose for the assessment when the caller names none', () => {
    remembered = 'phast';

    service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' }, scenarioOverrides: {}, legacyCopyFingerprint }]), 'baseline');

    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/phast/1', { shouldCollapse: true });
  });

  it('opens the module the caller names over the one the user chose before', () => {
    remembered = 'phast';

    service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' } }]), 'baseline', undefined, 'process-heating');

    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
  });

  it('opens Process Heating when Classic View cannot open the assessment, even if the user chose it before', () => {
    remembered = 'phast';

    service.goToAssessment(buildPhastAssessment([{ id: 'm1', scenarioOverrides: {} }]), 'baseline');

    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
  });

  it('opens a legacy assessment Process Heating has not saved in Process Heating when the user chose no module', () => {
    service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' } }]), 'baseline');

    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
  });

  it('opens a Process Heating assessment with a modification created in the rebuild in the rebuild', () => {
    service.goToAssessment(buildPhastAssessment([{ id: 'm1', scenarioOverrides: {} }]), 'baseline');

    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
  });

  it('opens the rebuild when asked to, whatever the saved data', () => {
    service.goToAssessment(buildPhastAssessment([]), 'baseline', undefined, 'process-heating');

    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
  });

  it('opens a legacy assessment Process Heating has saved in Process Heating', () => {
    service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Stale' }, scenarioOverrides: {} }]), 'baseline');

    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
  });

  it('opens an assessment Process Heating saved with a current legacy copy in the legacy module when asked to', () => {
    service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Mod 1' }, scenarioOverrides: {}, legacyCopyFingerprint }]), 'baseline', undefined, 'phast');

    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/phast/1', { shouldCollapse: true });
  });

  it('opens an assessment Process Heating saved before keeping the legacy copy current in Process Heating, even when asked for the legacy module', () => {
    service.goToAssessment(buildPhastAssessment([{ id: 'm1', phast: { name: 'Stale' }, scenarioOverrides: {} }]), 'baseline', undefined, 'phast');

    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1', { shouldCollapse: true });
  });

  it('opens the Process Heating view matching the requested tab', () => {
    const assessment = buildPhastAssessment([{ id: 'm1', scenarioOverrides: {} }]);

    service.goToAssessment(assessment, 'assessment');
    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1/assessment', { shouldCollapse: true });

    service.goToAssessment(assessment, 'report');
    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1/report', { shouldCollapse: true });
  });

  it('opens the Process Heating Assessment view for a set-up assessment when no tab is requested', () => {
    service.goToAssessment(buildPhastAssessment([{ id: 'm1', scenarioOverrides: {} }]));

    expect(dashboardService.navigateWithSidebarOptions).toHaveBeenCalledWith('/process-heating/1/assessment', { shouldCollapse: true });
  });
});
