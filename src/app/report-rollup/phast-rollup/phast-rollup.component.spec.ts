import { PhastResultsService } from '../../phast/phast-results.service';
import { ExecutiveSummaryService } from '../../phast/phast-report/executive-summary.service';
import { ConvertUnitsService } from '../../shared/convert-units/convert-units.service';
import { Assessment } from '../../shared/models/assessment';
import { ExecutiveSummary, PhastResults } from '../../shared/models/phast/phast';
import { Settings } from '../../shared/models/settings';
import { PhastReportRollupService } from '../phast-report-rollup.service';
import { PhastResultsData } from '../report-rollup-models';
import { ReportRollupService } from '../report-rollup.service';
import { PhastRollupComponent } from './phast-rollup.component';

describe('PhastRollupComponent', () => {
  it('charts a non-EAF electric baseline\'s fuel and electricity per year, like the other energy types', () => {
    const convertUnitsService = new ConvertUnitsService();
    const rollupService = new PhastReportRollupService({} as ExecutiveSummaryService, {} as PhastResultsService, convertUnitsService);
    rollupService.selectedPhastResults = [{
      name: 'Furnace',
      settings: { energySourceType: 'Electricity', furnaceType: 'Electrical Infrared', energyResultUnit: 'MMBtu' } as Settings,
      assessment: { phast: { operatingHours: { hoursPerYear: 8000 } } } as Assessment,
      baselineResults: { annualEnergyUsed: 40000, annualCost: 100, annualTotalFuelCost: 30, annualElectricityCost: 70 } as ExecutiveSummary,
      modificationResults: { annualEnergyUsed: 30000, annualCost: 80 } as ExecutiveSummary,
      baselineResultData: { electricalHeatDelivered: 3, energyInputHeatDelivered: 1, totalExhaustGas: 1 } as PhastResults,
    } as PhastResultsData];
    const component = new PhastRollupComponent(rollupService, convertUnitsService, {} as PhastResultsService, {} as ReportRollupService);
    component.settings = { phastRollupUnit: 'MMBtu', currency: '$' } as Settings;

    component.setPieChartData();

    const [furnace] = component.pieChartData;
    expect(furnace.electrotechFuelEnergyUsed).toBeCloseTo(2 * 8000, 6);
    expect(furnace.electrotechElectricityEnergyUsed).toBeCloseTo(3 * 8000, 6);
  });
});
