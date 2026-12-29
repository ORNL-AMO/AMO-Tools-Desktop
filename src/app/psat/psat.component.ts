import { physicalPumpStyle } from '../shared/pump-efficiency';
import { Component, OnInit, ViewChild, ElementRef, HostListener, ChangeDetectorRef } from '@angular/core';
import { Assessment } from '../shared/models/assessment';
import { PSAT, Modification, PsatOutputs } from '../shared/models/psat';
import { PsatService } from './psat.service';
import * as _ from 'lodash';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { Settings } from '../shared/models/settings';
import { CompareService } from './compare.service';
import { filter, firstValueFrom, Subscription } from 'rxjs';
import { ModalDirective } from 'ngx-bootstrap/modal';
import { SettingsDbService } from '../indexedDb/settings-db.service';
import { AssessmentDbService } from '../indexedDb/assessment-db.service';
import { PsatTabService } from './psat-tab.service';
import { PumpFluidService } from './pump-fluid/pump-fluid.service';
import { UntypedFormGroup } from '@angular/forms';
import { MotorService } from './motor/motor.service';
import { FieldDataService } from './field-data/field-data.service';
import { SettingsService } from '../settings/settings.service';
import { PumpOperationsService } from './pump-operations/pump-operations.service';
import { PsatIntegrationService } from '../shared/connected-inventory/psat-integration.service';
import { IntegrationStateService } from '../shared/connected-inventory/integration-state.service';
import { AnalyticsService } from '../shared/analytics/analytics.service';
import { copyObject, getNewIdString } from '../shared/helperFunctions';
import { PSAT_MAIN_VIEWS, PSAT_SETUP_GATED_VIEWS, PsatMainView } from './routing/psat.routing';
import { getMergedRouteData, isMainTabAllowed } from '../shared/main-tab-routing/main-tab-routing';

@Component({
    selector: 'app-psat',
    templateUrl: './psat.component.html',
    styleUrls: ['./psat.component.css'],
    standalone: false
})
export class PsatComponent implements OnInit {
  @ViewChild('changeModificationModal', { static: false }) public changeModificationModal: ModalDirective;
  @ViewChild('addNewModal', { static: false }) public addNewModal: ModalDirective;

  @ViewChild('header', { static: false }) header: ElementRef;
  @ViewChild('footer', { static: false }) footer: ElementRef;
  @ViewChild('content', { static: false }) content: ElementRef;
  @ViewChild('updateUnitsModal', { static: false }) public updateUnitsModal: ModalDirective;
  @ViewChild('smallTabSelect', { static: false }) smallTabSelect: ElementRef;

  showUpdateUnitsModal: boolean = false;
  oldSettings: Settings;
  containerHeight: number;
  modListOpen: boolean = false;
  
  @HostListener('window:resize', ['$event'])
  onResize(event) {
    this.getContainerHeight();
  }
  
  assessment: Assessment;
  currentTab: string = 'baseline';
  
  psatOptions: Array<any>;
  psatOptionsLength: number;
  psat1: { name: string, psat: PSAT };
  psat2: { name: string, psat: PSAT };
  
  sankeyLabelStyle: string = 'both';
  showSankeyLabelOptions: boolean;
  
  _psat: PSAT;
  settings: Settings;
  isModalOpen: boolean = false;
  mainTab: string = 'baseline';
  calcTab: string;
  modificationIndex: number = 0;
  selectedModSubscription: Subscription;
  connectedInventoryDataSub: Subscription;
  addNewSub: Subscription;
  modificationExists: boolean = false;
  mainTabSub: Subscription;
  routerEventsSub: Subscription;
  secondaryTabSub: Subscription;
  calcTabSub: Subscription;
  openModSub: Subscription;
  modalOpenSub: Subscription;
  showAdd: boolean;
  stepTabSubscription: Subscription;
  stepTab: string;
  toastData: { title: string, body: string, setTimeoutVal: number } = { title: '', body: '', setTimeoutVal: undefined };
  showToast: boolean = false;
  showWelcomeScreen: boolean = false;
  modificationModalOpen: boolean = false;
  smallScreenTab: string = 'form';
  hasConnectedMotorItem: boolean;
  showExportModal: boolean = false;
  showExportModalSub: Subscription;
  constructor(
    private router: Router,
    private psatService: PsatService,
    private psatIntegrationService: PsatIntegrationService,
    private integrationStateService: IntegrationStateService,
    private pumpOperationsService: PumpOperationsService,
    private activatedRoute: ActivatedRoute,
    private compareService: CompareService,
    private settingsDbService: SettingsDbService,
    private assessmentDbService: AssessmentDbService,
    private psatTabService: PsatTabService,
    private pumpFluidService: PumpFluidService,
    private motorService: MotorService,
    private fieldDataService: FieldDataService,
    private cd: ChangeDetectorRef,
    private settingsService: SettingsService,
    private analyticsService: AnalyticsService) {
  }

  ngOnInit() {
    this.analyticsService.sendEvent('view-pump-assessment');
    this.activatedRoute.params.subscribe(params => {
      this.assessment = this.assessmentDbService.findById(parseInt(params['id']));
      this.getSettings();
      if (!this.assessment || (this.assessment && this.assessment.type !== 'PSAT')) {
        this.router.navigate(['/not-found'], { queryParams: { measurItemType: 'assessment' }});
      } else { 
        this._psat = (JSON.parse(JSON.stringify(this.assessment.psat)));
        this.psatTabService.assessmentId = this.assessment.id;
        this.initModificationState();
        this.syncMainTabFromRoute();

        let fromConnectedItem = this.activatedRoute.snapshot.queryParamMap.get('fromConnectedItem');
        if (fromConnectedItem) {
          this.redirectFromConnectedInventory();
        } else {
          this.psatIntegrationService.setPSATConnectedInventoryData(this.assessment, this.settings);
        }

        let connectedInventory = this.activatedRoute.snapshot.queryParamMap.get('connectedInventory');
        if (connectedInventory) {
          this.save();
        }

        this.initSankeyList();
      }
    });
    
    this.routerEventsSub = this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe(() => {
      this.syncMainTabFromRoute();
    });
    this.mainTabSub = this.psatTabService.mainTab.subscribe(val => {
      this.mainTab = val;
      if (this.mainTab == 'diagram') {
        this.psatTabService.secondaryTab.next('system-curve');
      }
      else if (this.mainTab == 'assessment') {
        if (this.currentTab != 'explore-opportunities' && this.currentTab != 'modify-conditions') {
          this.psatTabService.secondaryTab.next('explore-opportunities');
        }
      }
      this.getContainerHeight();
    })
    this.secondaryTabSub = this.psatTabService.secondaryTab.subscribe(val => {
      this.currentTab = val;
      this.getContainerHeight();
    })

    this.calcTabSub = this.psatTabService.calcTab.subscribe(val => {
      this.calcTab = val;
    })

    this.selectedModSubscription = this.compareService.selectedModification.subscribe(mod => {
      if (mod && this._psat) {
        this.modificationIndex = _.findIndex(this._psat.modifications, (val) => {
          return val.psat.name == mod.name
        })
      } else {  
        this.modificationIndex = undefined;
      }
    })

    this.openModSub = this.compareService.openModificationModal.subscribe(val => {
      this.modificationModalOpen = val;
      if (val) {
        this.selectModificationModal()
      }
    })

    this.addNewSub = this.compareService.openNewModal.subscribe(val => {
      this.showAdd = val;
      if (val) {
        this.showAddNewModal();
      }
    });

    this.connectedInventoryDataSub = this.integrationStateService.connectedInventoryData.subscribe(connectedInventoryData => {
      this.hasConnectedMotorItem = this._psat.connectedItem && this._psat.connectedItem.inventoryType === 'motor';
        if (connectedInventoryData.shouldRestoreConnectedValues) {
          let updatedPsat: PSAT = this.psatIntegrationService.restoreConnectedAssessmentValues(connectedInventoryData, this._psat);
          this._psat = copyObject(updatedPsat);
          this.save();
        }
    });

    this.stepTabSubscription = this.psatTabService.stepTab.subscribe(val => {
      this.stepTab = val;
      if (this.assessment.psat.connectedItem && this.assessment.psat.connectedItem.inventoryType === 'pump') {
        this.psatIntegrationService.checkConnectedInventoryDiffers(this.assessment);
      }
    })

    this.modalOpenSub = this.psatService.modalOpen.subscribe(isOpen => {
      this.isModalOpen = isOpen;
    });

    this.showExportModalSub = this.psatTabService.showExportModal.subscribe(val => {
      this.showExportModal = val;
    });

    this.checkShowWelcomeScreen();
  }

  ngOnDestroy() {
    this.compareService.baselinePSAT = undefined;
    this.compareService.modifiedPSAT = undefined;
    if (this.addNewSub) this.addNewSub.unsubscribe();
    if (this.openModSub) this.openModSub.unsubscribe();
    if (this.selectedModSubscription) this.selectedModSubscription.unsubscribe();
    if (this.calcTabSub) this.calcTabSub.unsubscribe();
    if (this.secondaryTabSub) this.secondaryTabSub.unsubscribe();
    if (this.mainTabSub) this.mainTabSub.unsubscribe();
    if (this.routerEventsSub) this.routerEventsSub.unsubscribe();
    this.psatTabService.assessmentId = undefined;
    if (this.stepTabSubscription) this.stepTabSubscription.unsubscribe();    
    this.showExportModalSub.unsubscribe();
    this.modalOpenSub.unsubscribe();
    this.psatTabService.secondaryTab.next('explore-opportunities');
    this.psatTabService.mainTab.next('baseline');
    this.psatTabService.stepTab.next('baseline');
    this.psatTabService.modifyConditionsTab.next('pump-fluid');
    this.compareService.selectedModification.next(undefined);
    this.connectedInventoryDataSub.unsubscribe();
    this.integrationStateService.connectedInventoryData.next(this.integrationStateService.getEmptyConnectedInventoryData());
  }

  ngAfterViewInit() {
    setTimeout(() => {
      this.getContainerHeight();
    }, 100);
  }

  
  /**
   * The route is the source of truth for the main tab. Tabs the banner gates behind setup redirect to baseline when reached by URL or history.
   */
  syncMainTabFromRoute() {
    const mainView: PsatMainView = getMergedRouteData<PsatMainView>(this.activatedRoute.firstChild?.snapshot).mainView;
    if (!mainView || !this.assessment) {
      return;
    }
    if (isMainTabAllowed(PSAT_SETUP_GATED_VIEWS, mainView, this.assessment.psat.setupDone)) {
      this.psatTabService.mainTab.next(mainView);
    } else {
      this.router.navigate(['/psat', this.assessment.id, PSAT_MAIN_VIEWS[0]], { replaceUrl: true });
    }
  }

  redirectFromConnectedInventory() {
    this.psatTabService.stepTab.next('motor');
  }

  getContainerHeight() {
    if (this.content) {
      setTimeout(() => {
        let contentHeight = this.content.nativeElement.clientHeight;
        let headerHeight = this.header.nativeElement.clientHeight;
        let footerHeight = 0;
        if (this.footer) {
          footerHeight = this.footer.nativeElement.clientHeight;
        }
        this.containerHeight = contentHeight - headerHeight - footerHeight;
        if (this.smallTabSelect && this.smallTabSelect.nativeElement) {
          this.containerHeight = this.containerHeight - this.smallTabSelect.nativeElement.offsetHeight;
        }
      }, 100);
    }
  }

  initModificationState() {
    if (this._psat.modifications) {
      if (this._psat.modifications.length != 0) {
        this.modificationExists = true;
        this.modificationIndex = 0;
      }
      if (this._psat.setupDone) {
        this.compareService.setCompareVals(this._psat, 0);
      }
    } else {
      this._psat.modifications = new Array();
      this.modificationExists = false;
      this.compareService.setCompareVals(this._psat);
    }
  }

  initSankeyList() {
    this.psatOptions = new Array<any>();
    this.psatOptions.push({ name: 'Baseline', psat: this._psat });
    this.psat1 = this.psatOptions[0];
    this.showSankeyLabelOptions = ((this.psat1.name == 'Baseline' || this.psat1.name == null) && this.psat1.psat.setupDone) || (this.psat1.psat.valid && this.psat1.psat.valid.isValid);
    if (this._psat.modifications) {
      this._psat.modifications.forEach(mod => {
        this.psatOptions.push({ name: mod.psat.name, psat: mod.psat });
      })
      this.psat2 = this.psatOptions[1];
      this.psatOptionsLength = this.psatOptions.length;
    }
  }

  setSankeyLabelStyle(style: string) {
    this.sankeyLabelStyle = style;
  }

  getSettings() {
    this.settings = this.settingsDbService.getByAssessmentId(this.assessment, true);
    if (!this.settings) {
      let settings: Settings = this.settingsDbService.getByAssessmentId(this.assessment, false);
      this.addSettings(settings);
    }
  }

  continue() {
    this.psatTabService.continue();
  }

  back() {
    this.psatTabService.back();
  }

  getCanContinue() {
    if (this.stepTab == 'baseline') {
      return true;
    }
    else if (this.stepTab == 'operations') {
      let tmpForm: UntypedFormGroup = this.pumpOperationsService.getFormFromObj(this._psat.inputs);
      return tmpForm.valid;
    }
    else if (this.stepTab == 'pump-fluid') {
      let tmpForm: UntypedFormGroup = this.pumpFluidService.getFormFromObj(this._psat.inputs, false);
      return tmpForm.valid;
    } else if (this.stepTab == 'motor') {
      let tmpForm: UntypedFormGroup = this.motorService.getFormFromObj(this._psat.inputs);
      return tmpForm.valid;
    } else if (this.stepTab == 'field-data') {
      let tmpForm: UntypedFormGroup = this.fieldDataService.getFormFromObj(this._psat.inputs, true, this._psat.inputs.whatIfScenario);
      return tmpForm.valid && this._psat.setupDone;
    }
  }

  async save() {
    this.checkSetupDone();
    if (this._psat.modifications) {
      if (this._psat.modifications.length == 0) {
        this.modificationExists = false;
      } else {
        this.modificationExists = true;
      }
      this._psat.modifications.forEach(mod => {
        if (mod.psat.inputs.whatIfScenario) {
          mod.psat.inputs.load_estimation_method = this._psat.inputs.load_estimation_method;
          mod.psat.inputs.motor_field_current = this._psat.inputs.motor_field_current;
          mod.psat.inputs.motor_field_power = this._psat.inputs.motor_field_power;
          mod.psat = this.updateModificationCO2Savings(mod.psat);
        }
      });
    } else {
      this.modificationExists = false;
    }
    this.compareService.setCompareVals(this._psat, this.modificationIndex);
    this.assessment.psat = (JSON.parse(JSON.stringify(this._psat)));
    this.psatIntegrationService.setPSATConnectedInventoryData(this.assessment, this.settings);
    this.hasConnectedMotorItem = this._psat.connectedItem && this._psat.connectedItem.inventoryType === 'motor';
    if (this.assessment.psat.connectedItem && this.assessment.psat.connectedItem.inventoryType === 'pump') {
      this.psatIntegrationService.checkConnectedInventoryDiffers(this.assessment);
    }

    await firstValueFrom(this.assessmentDbService.updateWithObservable(this.assessment));
    let assessments: Assessment[] = await firstValueFrom(this.assessmentDbService.getAllAssessments());
    this.assessmentDbService.setAll(assessments);
    this.psatService.getResults.next(true);
    this.cd.detectChanges();
  }

  checkSetupDone() {
    let tmpPumpFluidForm: UntypedFormGroup = this.pumpFluidService.getFormFromObj(this._psat.inputs, false);
    let tmpMotorForm: UntypedFormGroup = this.motorService.getFormFromObj(this._psat.inputs);
    let tmpFieldDataForm: UntypedFormGroup = this.fieldDataService.getFormFromObj(this._psat.inputs, true, this._psat.inputs.whatIfScenario);
    if ((tmpPumpFluidForm.valid && tmpMotorForm.valid && tmpFieldDataForm.valid) || this.modificationExists) {
      this._psat.setupDone = true;
      this.initSankeyList();
    } else {
      this._psat.setupDone = false;
    }
  }

  saveAndUpdateSettings() {
    this.getSettings();
    this.save();
  }

  updateModificationCO2Savings(modPsat: PSAT) {
    if (this._psat.inputs.co2SavingsData) {
      if (!modPsat.inputs.co2SavingsData) {
        modPsat.inputs.co2SavingsData = this._psat.inputs.co2SavingsData;
      } else {
        modPsat.inputs.co2SavingsData.zipcode = this._psat.inputs.co2SavingsData.zipcode;
        modPsat.inputs.co2SavingsData.eGridSubregion = this._psat.inputs.co2SavingsData.eGridSubregion;
        if (!modPsat.inputs.co2SavingsData.totalEmissionOutputRate) {
          modPsat.inputs.co2SavingsData.totalEmissionOutputRate = this._psat.inputs.co2SavingsData.totalEmissionOutputRate;
        }
      }
    }
    return modPsat;
  }

  savePsat(newPSAT: PSAT) {
    this._psat = newPSAT;
    this.save();
  }

  goToReport() {
    this.psatTabService.goToMainTab('report');
  }

  closeReport() {
    this.psatTabService.goToMainTab('assessment');
  }

  selectModificationModal() {
    this.isModalOpen = true;
    this.modListOpen = true;
    this.changeModificationModal.show();
  }
  closeSelectModification() {
    this.isModalOpen = false;
    this.modListOpen = false;
    this.compareService.openModificationModal.next(false);
    this.changeModificationModal.hide();
  }
  showAddNewModal() {
    this.isModalOpen = true;
    this.addNewModal.show();
  }
  closeAddNewModal() {
    this.isModalOpen = false;
    this.compareService.openNewModal.next(false);
    this.addNewModal.hide();
  }

  saveNewMod(mod: Modification) {
    this._psat.modifications.push(mod);
    this.compareService.setCompareVals(this._psat, this._psat.modifications.length - 1);
    this.save();
    this.closeAddNewModal();
  }

  addNewMod() {
    let modName: string = 'Scenario ' + (this._psat.modifications.length + 1);
    let modification: Modification = {
      psat: {
        name: modName,
      },
      id: getNewIdString(),
      notes: {
        fieldDataNotes: '',
        motorNotes: '',
        pumpFluidNotes: '',
        systemBasicsNotes: ''
      },
      exploreOpportunities: this.currentTab == 'explore-opportunities'
    }
    modification.psat.inputs = (JSON.parse(JSON.stringify(this._psat.inputs)));
    if (modification.psat.inputs.co2SavingsData) {
      modification.psat.inputs.co2SavingsData.userEnteredModificationEmissions = modification.psat.inputs.co2SavingsData.userEnteredBaselineEmissions;
    }
    modification.psat.inputs.pump_style = 11;
    modification.psat.inputs.whatIfScenario = true;
    let baselineResults: PsatOutputs = this.psatService.resultsExisting(this._psat.inputs, this.settings);
    modification.psat.inputs.pump_specified = baselineResults.pump_efficiency;
    modification.psat.inputs.pumpEfficiencyModel = {version: 1, source: 'specified', originalPumpStyle: physicalPumpStyle(this._psat.inputs)};
    this.saveNewMod(modification)
  }

  async addSettings(settings: Settings) {
    let newSettings: Settings = this.settingsService.getNewSettingFromSetting(settings);
    newSettings = this.settingsService.setPumpSettingsUnitType(newSettings);
    newSettings.assessmentId = this.assessment.id;
    await firstValueFrom(this.settingsDbService.addWithObservable(newSettings));
    let updatedSettings = await firstValueFrom(this.settingsDbService.getAllSettings());
    this.settingsDbService.setAll(updatedSettings);
    this.settings = this.settingsDbService.getByAssessmentId(this.assessment, true);
  }

  initUpdateUnitsModal(oldSettings: Settings) {
    this.oldSettings = oldSettings;
    this.showUpdateUnitsModal = true;
    this.cd.detectChanges();
  }

  closeUpdateUnitsModal(updated?: boolean) {
    if (updated) {
      this.psatTabService.goToMainTab('baseline');
      this.psatTabService.stepTab.next('baseline');
    }
    this.showUpdateUnitsModal = false;
    this.cd.detectChanges();
  }

  selectUpdateAction(shouldUpdateData: boolean) {
    if (shouldUpdateData == true) {
      this.updateData();
    } else {
      this.save();
    }
    this.closeUpdateUnitsModal(shouldUpdateData);
  }

  updateData() {
    this._psat = this.psatService.convertExistingData(this._psat, this.oldSettings, this.settings);
    this._psat.existingDataUnits = this.settings.unitsOfMeasure;
    this.save();
    this.getSettings();

  }

  checkShowWelcomeScreen() {
    if (!this.settingsDbService.globalSettings.disablePsatTutorial) {
      this.showWelcomeScreen = true;
      this.psatService.modalOpen.next(true);
    }
  }

  async closeWelcomeScreen() {
    this.settingsDbService.globalSettings.disablePsatTutorial = true;
    await firstValueFrom(this.settingsDbService.updateWithObservable(this.settingsDbService.globalSettings));
    let updatedSettings: Settings[] = await firstValueFrom(this.settingsDbService.getAllSettings());  
    this.settingsDbService.setAll(updatedSettings);
    this.showWelcomeScreen = false;
    this.psatService.modalOpen.next(false);
  }

  setSmallScreenTab(selectedTab: string) {
    this.smallScreenTab = selectedTab;
  }

  closeExportModal(input: boolean){
    this.psatTabService.showExportModal.next(input);
  }
}
