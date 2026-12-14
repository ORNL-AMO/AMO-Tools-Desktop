import { inject, NgModule, provideEnvironmentInitializer } from '@angular/core';
import { ProcessHeatingModuleNoticeComponent } from '../shared/process-heating-module-notice/process-heating-module-notice.component';
import { BehaviorSubject } from 'rxjs';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Route, RouterModule } from '@angular/router';
import { FormControlErrorsComponent } from '../shared/form-control-errors.component';
import { InputUnitComponent } from '../shared/input-unit.component';
import { SettingsModule } from '../settings/settings.module';
import { Co2SavingsPhastModule } from '../phast/losses/operations/co2-savings-phast/co2-savings-phast.module';
import { FlueGasMoistureModalModule } from '../shared/flue-gas-moisture-modal/flue-gas-moisture-modal.module';
import { OperatingHoursModule } from '../shared/operating-hours/operating-hours.module';
import { PhastOperatingCostsModule } from '../shared/phast-operating-costs/phast-operating-costs.module';
import { SharedPipesModule } from '../shared/shared-pipes/shared-pipes.module';

import { ROUTE_TOKENS } from './constants/process-heating-routes';
import { deriveSteppedRoutes, STEPPED_ROUTES } from './routing/stepped-routes';
import { ProcessHeatingUiService } from './services/process-heating-ui.service';
import { TabNavHelper } from './services/tab-nav-helper.service';
import { ProcessHeatingAssessmentService } from './services/process-heating-assessment.service';
import { ProcessHeatingPersistenceService } from './services/process-heating-persistence.service';
import { ExpertViewTabStateService } from './services/expert-view-tab-state.service';
import { ModificationService } from './services/modification.service';
import { ProcessHeatingOperationsFormService } from './services/process-heating-operations-form.service';
import { ProcessHeatingResultsService } from './services/process-heating-results.service';
import { AuxiliaryEquipmentResultsService } from './services/auxiliary-equipment-results.service';
import { ProcessHeatingValidityService } from './services/process-heating-validity.service';
import { AtmosphereFormService } from './heat-balance/losses/atmosphere/atmosphere-form.service';
import { GasMaterialFormService } from './heat-balance/losses/charge-material/gas-form/gas-material-form.service';
import { LiquidMaterialFormService } from './heat-balance/losses/charge-material/liquid-form/liquid-material-form.service';
import { SolidMaterialFormService } from './heat-balance/losses/charge-material/solid-form/solid-material-form.service';
import { CoolingFormService } from './heat-balance/losses/cooling/cooling-form.service';
import { EnergyInputExhaustGasFormService } from './heat-balance/losses/energy-input-exhaust-gas/energy-input-exhaust-gas-form.service';
import { EnergyInputFormService } from './heat-balance/losses/energy-input/energy-input-form.service';
import { ExhaustGasFormService } from './heat-balance/losses/exhaust-gas/exhaust-gas-form.service';
import { ExtendedSurfaceFormService } from './heat-balance/losses/extended-surface/extended-surface-form.service';
import { FixtureFormService } from './heat-balance/losses/fixture/fixture-form.service';
import { FlueGasFormService } from './heat-balance/losses/flue-gas/flue-gas-form.service';
import { GasLeakageFormService } from './heat-balance/losses/gas-leakage/gas-leakage-form.service';
import { OpeningFormService } from './heat-balance/losses/opening/opening-form.service';
import { OtherFormService } from './heat-balance/losses/other/other-form.service';
import { SlagFormService } from './heat-balance/losses/slag/slag-form.service';
import { WallLossesFormService } from './heat-balance/losses/wall-losses/wall-losses-form.service';
import { ProcessHeatingAssessmentResolver } from './routing/process-heating-assessment.resolver';
import { requiresValidBaselineGuard } from './routing/requires-valid-baseline.guard';
import { flushPendingSaveGuard } from './routing/flush-pending-save.guard';
import { PhastChartsService } from '../phast/phast-report/phast-charts.service';
import { SankeySharedModule } from '../shared/sankey/sankey-shared.module';
import { PhastSankeyModule } from '../shared/phast-sankey/phast-sankey.module';
import { PieChartModule } from '../shared/pie-chart/pie-chart.module';
import { PhastResultsService } from '../phast/phast-results.service';
import { O2EnrichmentModule } from '../calculator/furnaces/o2-enrichment/o2-enrichment.module';
import { EnergyEquivalencyModule } from '../calculator/furnaces/energy-equivalency/energy-equivalency.module';
import { EnergyUseModule } from '../calculator/furnaces/energy-use/energy-use.module';
import { UnitConverterModule } from '../calculator/utilities/unit-converter/unit-converter.module';
import { MeteredEnergyService } from '../phast/metered-energy/metered-energy.service';
import { DesignedEnergyService } from '../phast/designed-energy/designed-energy.service';
import { LossesHelpModule } from '../phast/losses/losses-help/losses-help.module';
import { LossesService } from '../phast/losses/losses.service';
import { Co2SavingsPhastService } from '../phast/losses/operations/co2-savings-phast/co2-savings-phast.service';

import { ResultsPanelComponent } from './results-panel/results-panel.component';
import { PanelSplitterComponent } from './panel-splitter/panel-splitter.component';
import { AssessmentResultsComponent } from './results-panel/assessment-results/assessment-results.component';
import { EnergySourceMarkerComponent } from './energy-source-marker/energy-source-marker.component';
import { EnergySourceLegendComponent } from './energy-source-marker/energy-source-legend.component';
import { HelpPanelComponent } from './results-panel/help-panel/help-panel.component';
import { NotesComponent } from './results-panel/notes/notes.component';

import { ProcessHeatingAssessmentComponent } from './process-heating-assessment/process-heating-assessment.component';
import { ProcessHeatingBannerComponent } from './process-heating-banner/process-heating-banner.component';
import { BaselineComponent } from './baseline/baseline.component';
import { BaselineTabsComponent } from './baseline/baseline-tabs/baseline-tabs.component';
import { AssessmentComponent } from './assessment/assessment.component';
import { AddModificationComponent } from '../shared/add-modification/add-modification.component';
import { ModificationListComponent } from '../shared/modification-list/modification-list.component';
import { ExploreOpportunitiesComponent } from './explore-opportunities/explore-opportunities.component';
import { ChargeMaterialOpportunityComponent } from './explore-opportunities/charge-material-opportunity/charge-material-opportunity.component';
import { WallLossOpportunityComponent } from './explore-opportunities/wall-loss-opportunity/wall-loss-opportunity.component';
import { AtmosphereOpportunityComponent } from './explore-opportunities/atmosphere-opportunity/atmosphere-opportunity.component';
import { FixtureMaterialsHandlingOpportunityComponent } from './explore-opportunities/fixture-materials-handling-opportunity/fixture-materials-handling-opportunity.component';
import { FixtureCoolingOpportunityComponent } from './explore-opportunities/fixture-cooling-opportunity/fixture-cooling-opportunity.component';
import { SlagOpportunityComponent } from './explore-opportunities/slag-opportunity/slag-opportunity.component';
import { HeatSystemEfficiencyOpportunityComponent } from './explore-opportunities/heat-system-efficiency-opportunity/heat-system-efficiency-opportunity.component';
import { CoolingOpportunityComponent } from './explore-opportunities/cooling-opportunity/cooling-opportunity.component';
import { OpeningSizeOpportunityComponent } from './explore-opportunities/opening-size-opportunity/opening-size-opportunity.component';
import { OpeningEmissivityOpportunityComponent } from './explore-opportunities/opening-emissivity-opportunity/opening-emissivity-opportunity.component';
import { OpeningTimeOpenOpportunityComponent } from './explore-opportunities/opening-time-open-opportunity/opening-time-open-opportunity.component';
import { ExpertViewComponent } from './expert-view/expert-view.component';
import { FuelSwitchingComponent } from './expert-view/fuel-switching/fuel-switching.component';
import { ProcessHeatingDiagramComponent } from './diagram/process-heating-diagram.component';
import { ProcessHeatingSankeyComponent } from './sankey/process-heating-sankey.component';
import { SankeyResultsService } from './sankey/sankey-results.service';
import { ReportComponent } from './report/report.component';
import { EnergySummaryComponent } from './report/energy-summary/energy-summary.component';
import { EnergySummaryResultsService } from './report/energy-summary/energy-summary-results.service';
import { ResultsDataComponent } from './report/results-data/results-data.component';
import { ReportGraphsComponent } from './report/report-graphs/report-graphs.component';
import { ReportSankeyComponent } from './report/report-sankey/report-sankey.component';
import { ExecutiveSummaryComponent } from './report/executive-summary/executive-summary.component';
import { InvalidModificationAlertComponent } from './report/invalid-modification-alert/invalid-modification-alert.component';
import { ProcessHeatingReportAdapter } from './report/process-heating-report.adapter';
import { ReportBuilderModule } from '../shared/report-builder/report-builder.module';
import { InputSummaryResultsService } from './report/input-summary/input-summary-results.service';
import { ReportSankeyResultsService } from './report/report-sankey/report-sankey-results.service';
import { ReportGraphsResultsService } from './report/report-graphs/report-graphs-results.service';
import { ResultsDataResultsService } from './report/results-data/results-data-results.service';
import { ExecutiveSummaryResultsService } from './report/executive-summary/executive-summary-results.service';
import { PercentGraphModule } from '../shared/percent-graph/percent-graph.module';
import { BannerTooltipsModule } from '../shared/app-banner-tooltips/app-banner-tooltips.module';
import { ExportableResultsTableModule } from '../shared/exportable-results-table/exportable-results-table.module';
import { ReportTableCellPipe } from '../shared/pipes/report-table-cell.pipe';
import { InputSummaryComponent } from './report/input-summary/input-summary.component';
import { FacilityInfoComponent } from './report/facility-info/facility-info.component';
import { CalculatorsComponent } from './calculators/calculators.component';
import { CalculatorTabComponent } from './calculators/calculator-tab.component';
import { AssessmentSettingsComponent } from './assessment-settings/assessment-settings.component';
import { OperationsComponent } from './operations/operations.component';
import { HeatBalanceComponent } from './heat-balance/heat-balance.component';
import { HeatBalanceLossTabsComponent } from './heat-balance/heat-balance-loss-tabs/heat-balance-loss-tabs.component';
import { LossTabBadgeComponent } from './heat-balance/loss-tab-badge/loss-tab-badge.component';
import { AuxiliaryEquipmentComponent } from './auxiliary-equipment/auxiliary-equipment.component';
import { AuxiliaryEquipmentFormComponent } from './auxiliary-equipment/auxiliary-equipment-form.component';
import { AuxiliaryEquipmentHelpComponent } from './auxiliary-equipment/auxiliary-equipment-help.component';
import { AuxiliaryEquipmentFormService } from './auxiliary-equipment/auxiliary-equipment-form.service';
import { DesignedEnergyComponent } from './designed-energy/designed-energy.component';
import { MeteredEnergyComponent } from './metered-energy/metered-energy.component';
import { MeteredEnergyFormService } from './metered-energy/metered-energy-form.service';
import { DesignedEnergyFormService } from './designed-energy/designed-energy-form.service';
import { MeteredEnergyModule } from '../phast/metered-energy/metered-energy.module';
import { DesignedEnergyModule } from '../phast/designed-energy/designed-energy.module';
import { AuxiliaryEquipmentResultsComponent } from './results-panel/auxiliary-equipment-results/auxiliary-equipment-results.component';
import { EnergyValidationComponent } from './energy-validation/energy-validation.component';
import { EnergyValidationTabsComponent } from './energy-validation/energy-validation-tabs/energy-validation-tabs.component';
import { EnergyValidationResultsComponent } from './energy-validation/energy-validation-results/energy-validation-results.component';
import { OperatingHoursFieldComponent } from './energy-validation/operating-hours-field/operating-hours-field.component';

import { ChargeMaterialComponent } from './heat-balance/losses/charge-material/charge-material.component';
import { ChargeMaterialSolidFormComponent } from './heat-balance/losses/charge-material/solid-form/charge-material-solid-form.component';
import { ChargeMaterialLiquidFormComponent } from './heat-balance/losses/charge-material/liquid-form/charge-material-liquid-form.component';
import { ChargeMaterialGasFormComponent } from './heat-balance/losses/charge-material/gas-form/charge-material-gas-form.component';
import { AddSolidMaterialModalComponent } from './heat-balance/losses/charge-material/solid-form/add-solid-material-modal.component';
import { AddLiquidMaterialModalComponent } from './heat-balance/losses/charge-material/liquid-form/add-liquid-material-modal.component';
import { AddGasMaterialModalComponent } from './heat-balance/losses/charge-material/gas-form/add-gas-material-modal.component';
import { WallLossesComponent } from './heat-balance/losses/wall-losses/wall-losses.component';
import { WallLossesFormComponent } from './heat-balance/losses/wall-losses/wall-losses-form.component';
import { ExtendedSurfaceComponent } from './heat-balance/losses/extended-surface/extended-surface.component';
import { ExtendedSurfaceFormComponent } from './heat-balance/losses/extended-surface/extended-surface-form.component';
import { AtmosphereComponent } from './heat-balance/losses/atmosphere/atmosphere.component';
import { AtmosphereFormComponent } from './heat-balance/losses/atmosphere/atmosphere-form.component';
import { AddAtmosphereMaterialModalComponent } from './heat-balance/losses/atmosphere/add-atmosphere-material-modal.component';
import { FixtureComponent } from './heat-balance/losses/fixture/fixture.component';
import { FixtureFormComponent } from './heat-balance/losses/fixture/fixture-form.component';
import { CoolingComponent } from './heat-balance/losses/cooling/cooling.component';
import { GasCoolingFormComponent } from './heat-balance/losses/cooling/gas-cooling-form.component';
import { LiquidCoolingFormComponent } from './heat-balance/losses/cooling/liquid-cooling-form.component';
import { OpeningComponent } from './heat-balance/losses/opening/opening.component';
import { OpeningFormComponent } from './heat-balance/losses/opening/opening-form.component';
import { OtherComponent } from './heat-balance/losses/other/other.component';
import { OtherFormComponent } from './heat-balance/losses/other/other-form.component';
import { FlueGasComponent } from './heat-balance/losses/flue-gas/flue-gas.component';
import { FlueGasVolumeFormComponent } from './heat-balance/losses/flue-gas/flue-gas-volume-form.component';
import { AddFlueGasMaterialModalComponent } from './heat-balance/losses/flue-gas/add-flue-gas-material-modal.component';
import { FlueGasMassFormComponent } from './heat-balance/losses/flue-gas/flue-gas-mass-form.component';
import { FlueGasMoistureDialogComponent } from './heat-balance/losses/flue-gas/flue-gas-moisture-dialog.component';
import { FlueGasCalculatorDialogComponent } from './heat-balance/losses/flue-gas/flue-gas-calculator-dialog.component';
import { FlueGasConditionsFieldsComponent } from './heat-balance/losses/flue-gas/flue-gas-conditions-fields.component';
import { AddSolidLiquidFlueGasMaterialModalComponent } from './heat-balance/losses/flue-gas/add-solid-liquid-flue-gas-material-modal.component';
import { GasLeakageComponent } from './heat-balance/losses/gas-leakage/gas-leakage.component';
import { GasLeakageFormComponent } from './heat-balance/losses/gas-leakage/gas-leakage-form.component';
import { AirFuelRatioOpportunityComponent } from './explore-opportunities/air-fuel-ratio-opportunity/air-fuel-ratio-opportunity.component';
import { PreheatCombustionAirOpportunityComponent } from './explore-opportunities/preheat-combustion-air-opportunity/preheat-combustion-air-opportunity.component';
import { OperationsOpportunityComponent } from './explore-opportunities/operations-opportunity/operations-opportunity.component';
import { GasLeakageOpportunityComponent } from './explore-opportunities/gas-leakage-opportunity/gas-leakage-opportunity.component';
import { EnergyInputExhaustGasComponent } from './heat-balance/losses/energy-input-exhaust-gas/energy-input-exhaust-gas.component';
import { EnergyInputExhaustGasFormComponent } from './heat-balance/losses/energy-input-exhaust-gas/energy-input-exhaust-gas-form.component';
import { EnergyInputComponent } from './heat-balance/losses/energy-input/energy-input.component';
import { EnergyInputFormComponent } from './heat-balance/losses/energy-input/energy-input-form.component';
import { ExhaustGasComponent } from './heat-balance/losses/exhaust-gas/exhaust-gas.component';
import { ExhaustGasFormComponent } from './heat-balance/losses/exhaust-gas/exhaust-gas-form.component';
import { SlagComponent } from './heat-balance/losses/slag/slag.component';
import { SlagFormComponent } from './heat-balance/losses/slag/slag-form.component';
import { HeatSystemEfficiencyComponent } from './heat-balance/losses/heat-system-efficiency/heat-system-efficiency.component';

export const ROUTES: Route[] = [
  {
    path: '',
    component: ProcessHeatingAssessmentComponent,
    resolve: { data: ProcessHeatingAssessmentResolver },
    canDeactivate: [flushPendingSaveGuard],
    children: [
      { path: '', redirectTo: ROUTE_TOKENS.baseline, pathMatch: 'full' },
      {
        path: ROUTE_TOKENS.baseline,
        component: BaselineComponent,
        data: { mainView: ROUTE_TOKENS.baseline },
        children: [
          { path: '', redirectTo: ROUTE_TOKENS.assessmentSettings, pathMatch: 'full' },
          {
            path: ROUTE_TOKENS.assessmentSettings,
            component: AssessmentSettingsComponent,
            data: { childView: ROUTE_TOKENS.assessmentSettings, stepIndex: 0 },
          },
          {
            path: ROUTE_TOKENS.energyValidation,
            component: EnergyValidationComponent,
            children: [
              { path: '', redirectTo: ROUTE_TOKENS.designedEnergy, pathMatch: 'full' },
              {
                path: ROUTE_TOKENS.designedEnergy,
                component: DesignedEnergyComponent,
                data: { childView: ROUTE_TOKENS.designedEnergy, stepIndex: 1 },
              },
              {
                path: ROUTE_TOKENS.meteredEnergy,
                component: MeteredEnergyComponent,
                data: { childView: ROUTE_TOKENS.meteredEnergy, stepIndex: 2 },
              },
            ]
          },
          {
            path: ROUTE_TOKENS.heatBalance,
            component: HeatBalanceComponent,
            data: { childView: ROUTE_TOKENS.heatBalance },
            children: [
              { path: '', redirectTo: ROUTE_TOKENS.operations, pathMatch: 'full' },
              {
                path: ROUTE_TOKENS.operations,
                component: OperationsComponent,
                data: { lossSubView: ROUTE_TOKENS.operations, stepIndex: 3 },
              },
              {
                path: ROUTE_TOKENS.chargeMaterial,
                component: ChargeMaterialComponent,
                data: { lossSubView: ROUTE_TOKENS.chargeMaterial, stepIndex: 4 },
              },
              {
                path: ROUTE_TOKENS.flueGas,
                component: FlueGasComponent,
                data: { lossSubView: ROUTE_TOKENS.flueGas, stepIndex: 5 },
              },
              {
                path: ROUTE_TOKENS.wallLosses,
                component: WallLossesComponent,
                data: { lossSubView: ROUTE_TOKENS.wallLosses, stepIndex: 6 },
              },
              {
                path: ROUTE_TOKENS.extendedSurface,
                component: ExtendedSurfaceComponent,
                data: { lossSubView: ROUTE_TOKENS.extendedSurface, stepIndex: 7 },
              },
              {
                path: ROUTE_TOKENS.atmosphere,
                component: AtmosphereComponent,
                data: { lossSubView: ROUTE_TOKENS.atmosphere, stepIndex: 8 },
              },
              {
                path: ROUTE_TOKENS.fixture,
                component: FixtureComponent,
                data: { lossSubView: ROUTE_TOKENS.fixture, stepIndex: 9 },
              },
              {
                path: ROUTE_TOKENS.cooling,
                component: CoolingComponent,
                data: { lossSubView: ROUTE_TOKENS.cooling, stepIndex: 10 },
              },
              {
                path: ROUTE_TOKENS.opening,
                component: OpeningComponent,
                data: { lossSubView: ROUTE_TOKENS.opening, stepIndex: 11 },
              },
              {
                path: ROUTE_TOKENS.other,
                component: OtherComponent,
                data: { lossSubView: ROUTE_TOKENS.other, stepIndex: 12 },
              },
              {
                path: ROUTE_TOKENS.gasLeakage,
                component: GasLeakageComponent,
                data: { lossSubView: ROUTE_TOKENS.gasLeakage, stepIndex: 13 },
              },
              {
                path: ROUTE_TOKENS.energyInputExhaustGas,
                component: EnergyInputExhaustGasComponent,
                data: { lossSubView: ROUTE_TOKENS.energyInputExhaustGas, stepIndex: 14 },
              },
              {
                path: ROUTE_TOKENS.energyInput,
                component: EnergyInputComponent,
                data: { lossSubView: ROUTE_TOKENS.energyInput, stepIndex: 15 },
              },
              {
                path: ROUTE_TOKENS.exhaustGas,
                component: ExhaustGasComponent,
                data: { lossSubView: ROUTE_TOKENS.exhaustGas, stepIndex: 16 },
              },
              {
                path: ROUTE_TOKENS.slag,
                component: SlagComponent,
                data: { lossSubView: ROUTE_TOKENS.slag, stepIndex: 17 },
              },
              {
                path: ROUTE_TOKENS.heatSystemEfficiency,
                component: HeatSystemEfficiencyComponent,
                data: { lossSubView: ROUTE_TOKENS.heatSystemEfficiency, stepIndex: 18 },
              },
            ]
          },
          {
            path: ROUTE_TOKENS.auxiliaryEquipment,
            component: AuxiliaryEquipmentComponent,
            data: { childView: ROUTE_TOKENS.auxiliaryEquipment, stepIndex: 19 },
          },
        ]
      },
      {
        path: ROUTE_TOKENS.assessment,
        component: AssessmentComponent,
        data: { mainView: ROUTE_TOKENS.assessment, stepIndex: 20 },
        canActivate: [requiresValidBaselineGuard],
        children: [
          { path: '', redirectTo: ROUTE_TOKENS.exploreOpportunities, pathMatch: 'full' },
          {
            path: ROUTE_TOKENS.exploreOpportunities,
            component: ExploreOpportunitiesComponent,
            data: { childView: ROUTE_TOKENS.exploreOpportunities },
          },
          {
            path: ROUTE_TOKENS.expertView,
            component: ExpertViewComponent,
            data: { childView: ROUTE_TOKENS.expertView },
          },
        ]
      },
      {
        path: ROUTE_TOKENS.diagram,
        component: ProcessHeatingDiagramComponent,
        data: { mainView: ROUTE_TOKENS.diagram, stepIndex: 21 },
        canActivate: [requiresValidBaselineGuard],
      },
      {
        path: ROUTE_TOKENS.report,
        component: ReportComponent,
        data: { mainView: ROUTE_TOKENS.report, stepIndex: 22 },
        canActivate: [requiresValidBaselineGuard],
        children: [
          { path: '', redirectTo: ROUTE_TOKENS.energySummary, pathMatch: 'full' },
          {
            path: ROUTE_TOKENS.energySummary,
            component: EnergySummaryComponent,
            data: { childView: ROUTE_TOKENS.energySummary },
          },
          {
            path: ROUTE_TOKENS.executiveSummary,
            component: ExecutiveSummaryComponent,
            data: { childView: ROUTE_TOKENS.executiveSummary },
          },
          {
            path: ROUTE_TOKENS.resultsData,
            component: ResultsDataComponent,
            data: { childView: ROUTE_TOKENS.resultsData },
          },
          {
            path: ROUTE_TOKENS.reportGraphs,
            component: ReportGraphsComponent,
            data: { childView: ROUTE_TOKENS.reportGraphs },
          },
          {
            path: ROUTE_TOKENS.reportSankey,
            component: ReportSankeyComponent,
            data: { childView: ROUTE_TOKENS.reportSankey },
          },
          {
            path: ROUTE_TOKENS.inputSummary,
            component: InputSummaryComponent,
            data: { childView: ROUTE_TOKENS.inputSummary },
          },
          {
            path: ROUTE_TOKENS.facilityInfo,
            component: FacilityInfoComponent,
            data: { childView: ROUTE_TOKENS.facilityInfo },
          },
        ]
      },
      {
        path: ROUTE_TOKENS.sankey,
        component: ProcessHeatingSankeyComponent,
        data: { mainView: ROUTE_TOKENS.sankey, stepIndex: 23 },
        canActivate: [requiresValidBaselineGuard],
      },
      {
        path: ROUTE_TOKENS.calculators,
        component: CalculatorsComponent,
        data: { mainView: ROUTE_TOKENS.calculators, stepIndex: 24 },
        children: [
          { path: '', redirectTo: ROUTE_TOKENS.o2Enrichment, pathMatch: 'full' },
          {
            path: ROUTE_TOKENS.o2Enrichment,
            component: CalculatorTabComponent,
            data: { childView: ROUTE_TOKENS.o2Enrichment },
          },
          {
            path: ROUTE_TOKENS.fuelElectricityEquivalency,
            component: CalculatorTabComponent,
            data: { childView: ROUTE_TOKENS.fuelElectricityEquivalency },
          },
          {
            path: ROUTE_TOKENS.orificeMeter,
            component: CalculatorTabComponent,
            data: { childView: ROUTE_TOKENS.orificeMeter },
          },
          {
            path: ROUTE_TOKENS.unitConverter,
            component: CalculatorTabComponent,
            data: { childView: ROUTE_TOKENS.unitConverter },
          },
        ]
      },
    ]
  }
];

@NgModule({
  declarations: [
    ProcessHeatingAssessmentComponent,
    ProcessHeatingBannerComponent,
    ResultsPanelComponent,
    PanelSplitterComponent,
    AssessmentResultsComponent,
    EnergySourceMarkerComponent,
    EnergySourceLegendComponent,
    AuxiliaryEquipmentResultsComponent,
    HelpPanelComponent,
    NotesComponent,
    BaselineComponent,
    BaselineTabsComponent,
    AssessmentComponent,
    ExploreOpportunitiesComponent,
    ChargeMaterialOpportunityComponent,
    WallLossOpportunityComponent,
    AtmosphereOpportunityComponent,
    FixtureMaterialsHandlingOpportunityComponent,
    FixtureCoolingOpportunityComponent,
    SlagOpportunityComponent,
    HeatSystemEfficiencyOpportunityComponent,
    CoolingOpportunityComponent,
    OpeningSizeOpportunityComponent,
    OpeningEmissivityOpportunityComponent,
    OpeningTimeOpenOpportunityComponent,
    GasLeakageOpportunityComponent,
    AirFuelRatioOpportunityComponent,
    PreheatCombustionAirOpportunityComponent,
    OperationsOpportunityComponent,
    ExpertViewComponent,
    FuelSwitchingComponent,
    ProcessHeatingDiagramComponent,
    ProcessHeatingSankeyComponent,
    ReportComponent,
    CalculatorsComponent,
    CalculatorTabComponent,
    ExecutiveSummaryComponent,
    InvalidModificationAlertComponent,
    EnergySummaryComponent,
    ResultsDataComponent,
    ReportGraphsComponent,
    ReportSankeyComponent,
    InputSummaryComponent,
    FacilityInfoComponent,
    AssessmentSettingsComponent,
    OperationsComponent,
    HeatBalanceComponent,
    HeatBalanceLossTabsComponent,
    LossTabBadgeComponent,
    AuxiliaryEquipmentComponent,
    AuxiliaryEquipmentFormComponent,
    AuxiliaryEquipmentHelpComponent,
    EnergyValidationComponent,
    EnergyValidationTabsComponent,
    EnergyValidationResultsComponent,
    OperatingHoursFieldComponent,
    MeteredEnergyComponent,
    DesignedEnergyComponent,
    ChargeMaterialComponent,
    ChargeMaterialSolidFormComponent,
    ChargeMaterialLiquidFormComponent,
    ChargeMaterialGasFormComponent,
    AddSolidMaterialModalComponent,
    AddLiquidMaterialModalComponent,
    AddGasMaterialModalComponent,
    WallLossesComponent,
    WallLossesFormComponent,
    ExtendedSurfaceComponent,
    ExtendedSurfaceFormComponent,
    AtmosphereComponent,
    AtmosphereFormComponent,
    AddAtmosphereMaterialModalComponent,
    FixtureComponent,
    FixtureFormComponent,
    CoolingComponent,
    GasCoolingFormComponent,
    LiquidCoolingFormComponent,
    OpeningComponent,
    OpeningFormComponent,
    OtherComponent,
    OtherFormComponent,
    FlueGasComponent,
    FlueGasVolumeFormComponent,
    AddFlueGasMaterialModalComponent,
    FlueGasMassFormComponent,
    FlueGasConditionsFieldsComponent,
    FlueGasMoistureDialogComponent,
    FlueGasCalculatorDialogComponent,
    AddSolidLiquidFlueGasMaterialModalComponent,
    GasLeakageComponent,
    GasLeakageFormComponent,
    EnergyInputExhaustGasComponent,
    EnergyInputExhaustGasFormComponent,
    EnergyInputComponent,
    EnergyInputFormComponent,
    ExhaustGasComponent,
    ExhaustGasFormComponent,
    SlagComponent,
    SlagFormComponent,
    HeatSystemEfficiencyComponent,
  ],
  imports: [
    CommonModule,
    ProcessHeatingModuleNoticeComponent,
    FormsModule,
    ReactiveFormsModule,
    RouterModule.forChild(ROUTES),
    FormControlErrorsComponent,
    InputUnitComponent,
    SettingsModule,
    Co2SavingsPhastModule,
    OperatingHoursModule,
    FlueGasMoistureModalModule,
    PhastOperatingCostsModule,
    O2EnrichmentModule,
    EnergyEquivalencyModule,
    EnergyUseModule,
    UnitConverterModule,
    SharedPipesModule,
    LossesHelpModule,
    // Legacy Metered/Designed Energy help, reused as LossesHelpModule is until this module has its own.
    MeteredEnergyModule,
    DesignedEnergyModule,
    AddModificationComponent,
    ModificationListComponent,
    PercentGraphModule,
    ExportableResultsTableModule,
    BannerTooltipsModule,
    ReportTableCellPipe,
    ReportBuilderModule,
    PieChartModule,
    SankeySharedModule,
    PhastSankeyModule,
  ],
  providers: [
    { provide: STEPPED_ROUTES, useValue: deriveSteppedRoutes(ROUTES) },
    ProcessHeatingUiService,
    ExpertViewTabStateService,
    TabNavHelper,
    ProcessHeatingAssessmentService,
    ProcessHeatingPersistenceService,
    // Created with the module, so auto-save runs whichever route opens it.
    provideEnvironmentInitializer(() => inject(ProcessHeatingPersistenceService)),
    ModificationService,
    ProcessHeatingOperationsFormService,
    MeteredEnergyFormService,
    DesignedEnergyFormService,
    ProcessHeatingResultsService,
    AuxiliaryEquipmentResultsService,
    ProcessHeatingValidityService,
    // Stateless form builders for module-scoped services; each loss step still provides its own instance.
    SolidMaterialFormService,
    LiquidMaterialFormService,
    GasMaterialFormService,
    FlueGasFormService,
    FixtureFormService,
    WallLossesFormService,
    AuxiliaryEquipmentFormService,
    CoolingFormService,
    AtmosphereFormService,
    OpeningFormService,
    GasLeakageFormService,
    ExtendedSurfaceFormService,
    OtherFormService,
    SlagFormService,
    EnergyInputFormService,
    ExhaustGasFormService,
    EnergyInputExhaustGasFormService,
    ExecutiveSummaryResultsService,
    ResultsDataResultsService,
    ReportGraphsResultsService,
    SankeyResultsService,
    ReportSankeyResultsService,
    // Root-scoped legacy service that injects the module-scoped PhastResultsService, so it must be provided here
    // to resolve that dep from this module, not the root injector (SankeyService comes via PhastSankeyModule).
    // Remove this provider once this module has its own results service: build the chart data from that service
    // instead of PhastChartsService, or drop PhastChartsService's PhastResultsService dependency.
    PhastChartsService,
    InputSummaryResultsService,
    EnergySummaryResultsService,
    ProcessHeatingReportAdapter,
    ProcessHeatingAssessmentResolver,
    // Every loss step is rebuilt, but the heat balance totals still come from PhastResultsService.
    // It must only be read from - never edited to expose new fields for this module. As each loss
    // type gets its own local result service (see charge-material-results.service.ts), it stops
    // reading that field from here.
    PhastResultsService,
    MeteredEnergyService,
    DesignedEnergyService,
    Co2SavingsPhastService,
    // Legacy opening-losses help only toggles modalOpen; the real service pulls in the legacy form-service graph.
    { provide: LossesService, useValue: { modalOpen: new BehaviorSubject<boolean>(false) } },
  ]
})
export class ProcessHeatingAssessmentModule {}
