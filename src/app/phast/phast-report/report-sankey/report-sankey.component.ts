import { Component, OnInit, Input } from '@angular/core';
import { PHAST, ExecutiveSummary } from '../../../shared/models/phast/phast';
import { Settings } from '../../../shared/models/settings';
import { Assessment } from '../../../shared/models/assessment';
import { ExecutiveSummaryService } from '../executive-summary.service';
import { SankeyScenarioOption } from '../../../shared/sankey/sankey-scenario-picker/sankey-scenario-picker.component';
import { withEnergySource } from '../../../process-heating-assessment/services/scenario-settings.util';

export interface PhastSankeyScenario {
  scenario: PHAST;
  /** The scenario's settings, with its own energy source applied */
  settings: Settings;
  costSavings: number;
  energySavings: number;
}

@Component({
    selector: 'app-report-sankey',
    templateUrl: './report-sankey.component.html',
    styleUrls: ['./report-sankey.component.css'],
    standalone: false
})
export class ReportSankeyComponent implements OnInit {
  @Input()
  phast: PHAST;
  @Input()
  settings: Settings;
  @Input()
  assessment: Assessment;

  baseline: ExecutiveSummary;

  energySavingsUnit: string;

  assessmentName: string;
  phastOptions: Array<SankeyScenarioOption>;
  sankeyScenarios: Array<PhastSankeyScenario> = [];
  modExists: boolean = false;
  private scenarioSettings = new Map<PHAST, Settings>();
  constructor(private executiveSummaryService: ExecutiveSummaryService) { }

  ngOnInit() {
    this.baseline = this.executiveSummaryService.getSummary(this.phast, false, this.settings, this.phast);
    this.assessmentName = this.assessment.name.replace(/\s/g, '');
    this.assessmentName = this.assessmentName.replace('(', '');
    this.assessmentName = this.assessmentName.replace(')', '');
    this.modExists = !!this.phast.modifications?.length;
    const phasts = [this.phast, ...(this.phast.modifications ?? []).map(mod => mod.phast!)];
    this.scenarioSettings = new Map([
      [this.phast, this.settings],
      ...(this.phast.modifications ?? []).map(mod => [mod.phast!, withEnergySource(this.settings, mod.energySource)] as [PHAST, Settings]),
    ]);
    this.phastOptions = phasts.map(phast => ({ name: phast.name, value: phast }));
    this.sankeyScenarios = phasts.map(phast => {
      const { costSavings, energySavings } = this.getSavings(phast);
      return { scenario: phast, settings: this.scenarioSettings.get(phast), costSavings, energySavings };
    });

    this.energySavingsUnit = this.settings.energyResultUnit + "/yr";
  }

  setPhast(sankeyScenario: PhastSankeyScenario, selectedPhast: PHAST) {
    sankeyScenario.scenario = selectedPhast;
    sankeyScenario.settings = this.scenarioSettings.get(selectedPhast);
    const { costSavings, energySavings } = this.getSavings(selectedPhast);
    sankeyScenario.costSavings = costSavings;
    sankeyScenario.energySavings = energySavings;
  }

  getSavings(selectedPhast: PHAST): { costSavings: number, energySavings: number } {
    let isMod = selectedPhast !== this.phast;
    let tmpSummary = this.executiveSummaryService.getSummary(selectedPhast, isMod, this.scenarioSettings.get(selectedPhast), this.phast, this.baseline);
    return { costSavings: tmpSummary.annualCostSavings ?? 0, energySavings: tmpSummary.annualEnergySavings ?? 0 };
  }
}
