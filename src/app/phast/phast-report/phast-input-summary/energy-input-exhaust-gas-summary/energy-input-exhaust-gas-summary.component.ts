import { Component, OnInit, Input, ViewChild, ElementRef } from '@angular/core';
import { PHAST } from '../../../../shared/models/phast/phast';
import { Settings } from '../../../../shared/models/settings';
import { pairScenarioLosses } from '../../scenario-loss-pairing.util';
@Component({
    selector: 'app-energy-input-exhaust-gas-summary',
    templateUrl: './energy-input-exhaust-gas-summary.component.html',
    styleUrls: ['./energy-input-exhaust-gas-summary.component.css'],
    standalone: false
})
export class EnergyInputExhaustGasSummaryComponent implements OnInit {
  @Input()
  phast: PHAST;
  @Input()
  settings: Settings;
  @Input()
  printView: boolean;
  
  numLosses: number = 0;
  collapse: boolean = true;
  lossData: Array<any>;
  numMods: number = 0;
  
  @ViewChild('copyTable', { static: false }) copyTable: ElementRef;  
  copyTableString: any;

  constructor() { }

  ngOnInit() {
    this.lossData = new Array();
    if (this.phast.losses) {
      if (this.phast.modifications) {
        this.numMods = this.phast.modifications.length;
      }
      const scenarioLosses = pairScenarioLosses(this.phast.losses.energyInputExhaustGasLoss, (this.phast.modifications ?? []).map(mod => mod.phast.losses.energyInputExhaustGasLoss));
      if (scenarioLosses.length) {
        this.numLosses = scenarioLosses.length;
        scenarioLosses.forEach(({ baseline: loss, modifications }) => {
          let modificationData = modifications.map(modLoss => modLoss ?? {});
          this.lossData.push({
            baseline: loss ?? {},
            modifications: modificationData
          });
        });
      }
    }
  }

  toggleCollapse() {
    this.collapse = !this.collapse;
  }
  
  updateCopyTableString() {
    this.copyTableString = this.copyTable.nativeElement.innerText;
  }
  

  //TODO: Calculate Available Heat
}
