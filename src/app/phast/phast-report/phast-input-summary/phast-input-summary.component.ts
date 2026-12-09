import { Component, OnInit, Input } from '@angular/core';
import { PHAST, ShowResultsCategories } from '../../../shared/models/phast/phast';
import { Settings } from '../../../shared/models/settings';
import { PhastResultsService } from '../../phast-results.service';
import { withEnergySource } from '../../../process-heating-assessment/services/scenario-settings.util';

@Component({
    selector: 'app-phast-input-summary',
    templateUrl: './phast-input-summary.component.html',
    styleUrls: ['./phast-input-summary.component.css'],
    standalone: false
})
export class PhastInputSummaryComponent implements OnInit {
  @Input()
  settings: Settings;
  @Input()
  phast: PHAST;
  @Input()
  showPrint: boolean;

  lossCategories: ShowResultsCategories;
  constructor(private phastResultsService: PhastResultsService) { }

  ngOnInit() {
    const modificationSettings = (this.phast.modifications ?? []).map(mod => withEnergySource(this.settings, mod.energySource));
    this.lossCategories = this.phastResultsService.getAnyScenarioResultCategories([this.settings, ...modificationSettings]);
  }

}
