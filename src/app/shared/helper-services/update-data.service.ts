import { Injectable } from '@angular/core';
import { Assessment } from '../models/assessment';
import { Diagram } from '../models/diagram';
import { FlowDiagramData, migrateFlowDiagramFieldNames, migrateInapplicableNodeTotals } from 'process-flow-lib';
import { SSMT } from '../models/steam/ssmt';
import { AirLeakSurveyTreasureHunt, CompressedAirPressureReductionTreasureHunt, CompressedAirReductionTreasureHunt, ElectricityReductionTreasureHunt, HeatCascadingTreasureHunt, LightingReplacementTreasureHunt, PowerFactorCorrectionTreasureHunt, Treasure, WaterReductionTreasureHunt } from '../models/treasure-hunt';
import { LightingReplacementData } from '../models/lighting';
import { FSAT } from '../models/fans';
import { AirLeakSurveyData, CompressedAirPressureReductionData, CompressedAirReductionData, ElectricityReductionData, FacilityCompressorData, LegacyWaterReductionData, WaterReductionData } from '../models/standalone';
import { PSAT } from '../models/psat';
import { PHAST } from '../models/phast/phast';
import { ConvertUnitsService } from '../convert-units/convert-units.service';
import { FlueGasByMass, FlueGasByVolume } from '../models/phast/losses/flueGas';
import { environment } from '../../../environments/environment';
import { getNewIdString } from '../helperFunctions';
import { Calculator } from '../models/calculators';
import { Settings } from '../models/settings';
import { SteamPressureOrTemp, SteamQuality } from '../models/steam/steam-inputs';
import { AdjustedOrActual, BilledForDemand, MonthyInputs } from '../../calculator/utilities/power-factor-correction/power-factor-correction.service';
import { ProcessCoolingAssessment } from '../models/process-cooling-assessment';
import { getTowerTypeDependentValues } from '../../process-cooling-assessment/constants/process-cooling-constants';
import { LegacyModification } from '../../process-heating-assessment/models/modification';
import { fingerprintLegacyCopy } from '../../process-heating-assessment/services/legacy-phast-copy.util';

@Injectable()
export class UpdateDataService {

    constructor(private convertUnitsService: ConvertUnitsService) { }

    updateAssessmentVersion(assessment: Assessment, settings?: Settings): Assessment {
        console.log('current Assessment version: ' + assessment.appVersion);
        if (assessment.type === 'PSAT') {
            return this.updatePsat(assessment);
        } else if (assessment.type === 'FSAT') {
            return this.updateFsat(assessment);
        } else if (assessment.type === 'PHAST') {
            return this.updatePhast(assessment);
        } else if (assessment.type == 'SSMT') {
            return this.updateSSMT(assessment);
        } else if (assessment.type === 'TreasureHunt') {
            return this.updateTreasureHunt(assessment, settings);
        } else if (assessment.type === 'WasteWater') {
            return this.updateWasteWater(assessment);
        } else if (assessment.type === 'CompressedAir') {
            return this.updateCompressedAir(assessment);
        } else if (assessment.type === 'Water') {
            return this.updateWater(assessment);
        } else if (assessment.type === 'ProcessCooling') {
            return this.updateProcessCooling(assessment);
        }
    }

    /**
     * No legacy fields to migrate on `assessment.water` itself — the diagram-side
     * rename lives in `updateWaterDiagram()` below. This just advances `appVersion`
     * so `AssessmentDbService`'s version check stops re-running every startup.
     */
    updateWater(assessment: Assessment): Assessment {
        assessment.appVersion = environment.version;
        return assessment;
    }

    /**
     * Applies the shared `process-flow-lib` field migrations to a saved diagram's
     * `flowDiagramData`, also used by the React diagram's upgrade path. Runs from
     * AssessmentDbService.getAllAssessments() at app startup, before any Angular
     * service reads the field.
     */
    updateWaterDiagram(diagram: Diagram): Diagram {
        const flowDiagramData: FlowDiagramData = diagram.waterDiagram?.flowDiagramData;
        if (flowDiagramData) {
            migrateFlowDiagramFieldNames(flowDiagramData);
            migrateInapplicableNodeTotals(flowDiagramData);
        }
        return diagram;
    }


    updateProcessCooling(assessment: Assessment): Assessment {
        assessment.appVersion = environment.version;
        if (assessment.processCooling) {
            assessment.processCooling = this.updateTowerFanSpeedType(assessment.processCooling);
        }
        return assessment;
    }

    updateTowerFanSpeedType(processCooling: ProcessCoolingAssessment): ProcessCoolingAssessment {
        if (processCooling.systemInformation?.towerInput && processCooling.systemInformation.towerInput.towerType != null) {
            processCooling.systemInformation.towerInput.fanSpeedType = getTowerTypeDependentValues(processCooling.systemInformation.towerInput.towerType).fanSpeedType;
        }
        if (processCooling.modifications) {
            processCooling.modifications.forEach(mod => {
                if (mod.upgradeCoolingTowerFans && mod.upgradeCoolingTowerFans.towerType != null) {
                    mod.upgradeCoolingTowerFans.fanSpeedType = getTowerTypeDependentValues(mod.upgradeCoolingTowerFans.towerType).fanSpeedType;
                }
            });
        }
        return processCooling;
    }

    updateWasteWater(assessment: Assessment): Assessment {
        //logic for updating wastewater data
        assessment.appVersion = environment.version;
        if (assessment.wasteWater.baselineData && !assessment.wasteWater.baselineData.operations) {
            assessment.wasteWater.baselineData.operations = {
                MaxDays: 100,
                TimeIncrement: .5,
                operatingMonths: 12,
                EnergyCostUnit: 0.09
            };
        };

        if (assessment.wasteWater.modifications) {
            assessment.wasteWater.modifications.forEach(mod => {
                if (!mod.operations) {
                    mod.operations = {
                        MaxDays: 100,
                        TimeIncrement: .5,
                        operatingMonths: 12,
                        EnergyCostUnit: 0.09
                    };
                }
                if (!mod.activatedSludgeData.isUserDefinedSo) {
                    mod.activatedSludgeData.isUserDefinedSo = true;
                }
            })
        }

        if (!assessment.wasteWater.baselineData.activatedSludgeData.isUserDefinedSo) {
            assessment.wasteWater.baselineData.activatedSludgeData.isUserDefinedSo = true;
        }

        return assessment;
    }

    updateCompressedAir(assessment: Assessment): Assessment {
        assessment.appVersion = environment.version;

        //check mid turndown and turndown performance points
        if (assessment.compressedAirAssessment && assessment.compressedAirAssessment.compressorInventoryItems
            && assessment.compressedAirAssessment.compressorInventoryItems.length > 0) {
            assessment.compressedAirAssessment.compressorInventoryItems.forEach(item => {
                if (!item.performancePoints.midTurndown) {
                    item.performancePoints.midTurndown = {
                        dischargePressure: undefined,
                        isDefaultPower: true,
                        airflow: undefined,
                        isDefaultAirFlow: true,
                        power: undefined,
                        isDefaultPressure: true
                    };
                }
                if (!item.performancePoints.turndown) {
                    item.performancePoints.turndown = {
                        dischargePressure: undefined,
                        isDefaultPower: true,
                        airflow: undefined,
                        isDefaultAirFlow: true,
                        power: undefined,
                        isDefaultPressure: true
                    }
                }
            });
        };

        // check end use data
        if (assessment.compressedAirAssessment && !assessment.compressedAirAssessment.endUseData) {
            assessment.compressedAirAssessment.endUseData = {
                endUseDayTypeSetup: {
                    selectedDayTypeId: undefined,
                    dayTypeLeakRates: [
                        {
                            dayTypeId: undefined,
                            dayTypeLeakRate: 0
                        }
                    ],
                },
                dayTypeAirFlowTotals: undefined,
                endUses: new Array(),
            };
        };

        //check trim selections
        if (assessment.compressedAirAssessment && assessment.compressedAirAssessment.systemInformation) {
            if (!assessment.compressedAirAssessment.systemInformation.trimSelections) {
                assessment.compressedAirAssessment.systemInformation.trimSelections = [];

                if (assessment.compressedAirAssessment.compressedAirDayTypes && assessment.compressedAirAssessment.compressedAirDayTypes.length > 0) {
                    let trimCompressorId: string = undefined;
                    if (assessment.compressedAirAssessment.compressorInventoryItems && assessment.compressedAirAssessment.compressorInventoryItems.length > 0) {
                        trimCompressorId = assessment.compressedAirAssessment.compressorInventoryItems[0].itemId;
                    }
                    //trim compressor id
                    assessment.compressedAirAssessment.systemInformation.trimSelections = assessment.compressedAirAssessment.compressedAirDayTypes.map(dayType => {
                        return {
                            dayTypeId: dayType.dayTypeId,
                            compressorId: trimCompressorId
                        };
                    });
                }
            }
        }

        //check day type leak rates
        if (!assessment.compressedAirAssessment.endUseData.endUseDayTypeSetup.dayTypeLeakRates || assessment.compressedAirAssessment.endUseData.endUseDayTypeSetup.dayTypeLeakRates.length == 0) {
            assessment.compressedAirAssessment.endUseData.endUseDayTypeSetup.dayTypeLeakRates = [];
            if (assessment.compressedAirAssessment.compressedAirDayTypes && assessment.compressedAirAssessment.compressedAirDayTypes.length > 0) {
                assessment.compressedAirAssessment.endUseData.endUseDayTypeSetup.dayTypeLeakRates = assessment.compressedAirAssessment.compressedAirDayTypes.map(dayType => {
                    return {
                        dayTypeId: dayType.dayTypeId,
                        dayTypeLeakRate: 0
                    };
                });
            }
        }

        //set multiCompressorSystemControls
        if (assessment.compressedAirAssessment && assessment.compressedAirAssessment.systemInformation) {
            if (!assessment.compressedAirAssessment.systemInformation.multiCompressorSystemControls) {
                if (assessment.compressedAirAssessment.systemInformation.isSequencerUsed) {
                    assessment.compressedAirAssessment.systemInformation.multiCompressorSystemControls = 'targetPressureSequencer';
                } else {
                    assessment.compressedAirAssessment.systemInformation.multiCompressorSystemControls = 'cascading';
                }
            }
        }

        //add replace compressor to modifications
        if (assessment.compressedAirAssessment && assessment.compressedAirAssessment.modifications) {
            assessment.compressedAirAssessment.modifications.forEach(mod => {
                if (!mod.replaceCompressor) {
                    mod['replaceCompressor'] = {
                        order: 100,
                        implementationCost: 0,
                        salvageValue: 0,
                        currentCompressorMapping: [],
                        replacementCompressorMapping: [],
                        trimSelections: []
                    };

                    if (assessment.compressedAirAssessment.compressorInventoryItems?.length > 0) {
                        mod.replaceCompressor.currentCompressorMapping = assessment.compressedAirAssessment.compressorInventoryItems?.map(item => {
                            return {
                                originalCompressorId: item.itemId,
                                isReplaced: false
                            };
                        })
                    }

                    if (assessment.compressedAirAssessment.systemInformation.trimSelections?.length > 0) {
                        mod.replaceCompressor.trimSelections = assessment.compressedAirAssessment.systemInformation.trimSelections.map(selection => {
                            return {
                                dayTypeId: selection.dayTypeId,
                                compressorId: selection.compressorId
                            };
                        });
                    }

                }
            })
        }

        // add flow reallocation to modifications
        if (assessment.compressedAirAssessment.modifications && assessment.compressedAirAssessment.modifications.length > 0) {
            assessment.compressedAirAssessment.modifications.forEach(mod => {
                if (mod.flowReallocation === undefined || mod.flowReallocation === null) {
                    mod.flowReallocation = {
                        implementationCost: 0
                    }
                }
            });
        }
        return assessment;
    }

    updateAssessmentCalculatorVersion(assessmentCalculators: Calculator) {
        if (assessmentCalculators) {
            if (assessmentCalculators.bleedTestInputs) {
                if (assessmentCalculators.bleedTestInputs.atmosphericPressure === undefined || assessmentCalculators.bleedTestInputs.atmosphericPressure === null) {
                    assessmentCalculators.bleedTestInputs.atmosphericPressure = 14.7;
                }
            }

            if (assessmentCalculators.airSystemCapacityInputs && assessmentCalculators.airSystemCapacityInputs.leakRateInput) {
                if (assessmentCalculators.airSystemCapacityInputs.leakRateInput.dischargeTime) {
                    assessmentCalculators.airSystemCapacityInputs.leakRateInput.dischargeTime = assessmentCalculators.airSystemCapacityInputs.leakRateInput.dischargeTime / 60;
                }
            }

        }
        return assessmentCalculators;

    }

    updatePsat(assessment: Assessment): Assessment {
        if (assessment.psat.modifications && assessment.psat.modifications.length > 0) {
            assessment.psat.modifications.map(mod => {
                if (mod.id === undefined || mod.id === null) {
                    mod.id = getNewIdString();
                }
            });
        }
        assessment.appVersion = environment.version;

        if (assessment.psat.inputs.line_frequency === 0) {
            assessment.psat.inputs.line_frequency = 50;
        }
        if (assessment.psat.inputs.line_frequency === 1) {
            assessment.psat.inputs.line_frequency = 60;
        }
        if (assessment.psat.modifications) {
            assessment.psat.modifications.forEach(mod => {
                mod.psat = this.addWhatIfScenarioPsat(mod.psat);
                if (mod.psat.inputs.line_frequency === 0) {
                    mod.psat.inputs.line_frequency = 50;
                }
                if (mod.psat.inputs.line_frequency === 1) {
                    mod.psat.inputs.line_frequency = 60;
                }
            })
        }

        return assessment;
    }

    addWhatIfScenarioPsat(psat: PSAT): PSAT {
        if (!psat.inputs.whatIfScenario) {
            psat.inputs.whatIfScenario = true;
        }
        return psat;
    }

    updateFsat(assessment: Assessment): Assessment {
        if (assessment.fsat.modifications && assessment.fsat.modifications.length > 0) {
            assessment.fsat.modifications.map(mod => {
                if (mod.id === undefined || mod.id === null) {
                    mod.id = getNewIdString();
                }
            });
        }
        assessment.appVersion = environment.version;
        if (assessment.fsat.fieldData && !assessment.fsat.fieldData.inletVelocityPressure) {
            assessment.fsat.fieldData.inletVelocityPressure = 0;
            assessment.fsat.fieldData.usingStaticPressure = true;
        }

        assessment.fsat = this.updateSpecificHeatRatio(assessment.fsat);
        if (!assessment.fsat.fsatOperations) {
            assessment.fsat = this.addFsatOperations(assessment.fsat);
        }
        if (assessment.fsat.modifications) {
            assessment.fsat.modifications.forEach(mod => {
                mod.fsat = this.updateSpecificHeatRatio(mod.fsat);
                mod.fsat = this.addWhatIfScenarioFsat(mod.fsat);
                mod.fsat = this.addFsatOperations(mod.fsat);
            });
        }
        return assessment;
    }

    addWhatIfScenarioFsat(fsat: FSAT): FSAT {
        if (!fsat.whatIfScenario) {
            fsat.whatIfScenario = true;
        }
        return fsat;
    }

    addFsatOperations(fsat: FSAT): FSAT {
        if (!fsat.fsatOperations) {
            let operatingHours: number = 8760;
            let cost: number = .06;
            if (fsat.fieldData['operatingHours']) {
                operatingHours = fsat.fieldData['operatingHours'];
            }
            if (fsat.fieldData['cost']) {
                cost = fsat.fieldData['cost'];
            }
            fsat.fsatOperations = {
                operatingHours: operatingHours,
                cost: cost,
            }
        }
        return fsat;
    }

    updateSpecificHeatRatio(fsat: FSAT): FSAT {
        if (fsat.fieldData['specificHeatRatio'] && !fsat.baseGasDensity.specificHeatRatio) {
            fsat.baseGasDensity.specificHeatRatio = fsat.fieldData['specificHeatRatio'];
        }
        return fsat;
    }

    updatePhast(assessment: Assessment): Assessment {
        if (assessment.phast.modifications && assessment.phast.modifications.length > 0) {
            assessment.phast.modifications.map(mod => {
                if (mod.id === undefined || mod.id === null) {
                    mod.id = getNewIdString();
                }
            });
        }

        if (!assessment.phast.operatingHours) {
            assessment.phast.operatingHours = {
                weeksPerYear: 52.14,
                daysPerWeek: 7,
                hoursPerDay: 24,
                minutesPerHour: 60,
                secondsPerMinute: 60,
                hoursPerYear: 8760
            };
        }
        if (!assessment.phast.operatingCosts) {
            assessment.phast.operatingCosts = {
                fuelCost: 3.99,
                steamCost: 4.69,
                electricityCost: .066
            };
        }

        const baselineLossDataUnits = assessment.phast.lossDataUnits;
        assessment.phast = this.updatePhastLosses(assessment.phast, baselineLossDataUnits);
        assessment.phast.modifications?.forEach(mod => this.updatePhastModificationLosses(mod as LegacyModification, baselineLossDataUnits));

        assessment.appVersion = environment.version;
        return assessment;
    }

    /**
     * A new loss migration goes here, so it reaches the baseline and both copies of each modification's data.
     * @param phast the baseline, a modification's legacy copy or its rebuild overrides
     * @param lossDataUnits the unit system `phast`'s losses are entered in
     * @returns `phast`, migrated in place
     */
    updatePhastLosses(phast: PHAST, lossDataUnits: string): PHAST {
        phast = this.updateMoistureInAirCombustion(phast);
        phast = this.updateFlueGas(phast, lossDataUnits);
        phast = this.updateEnergyInputExhaustGasLoss(phast);
        return this.updateLossNames(phast);
    }

    /**
     * Migrates the legacy copy and, for a modification the rebuild saved, its overrides. The fingerprint is refreshed only
     * when the copy matched it before, so a Classic View edit still counts as one on the next open.
     * @param modification a modification as saved by either module, migrated in place
     * @param baselineLossDataUnits the baseline's unit system, for overrides that don't carry their own
     */
    private updatePhastModificationLosses(modification: LegacyModification, baselineLossDataUnits: string) {
        const copyMatchedFingerprint = !!modification.phast && !!modification.legacyCopyFingerprint
            && fingerprintLegacyCopy(modification).phast === modification.legacyCopyFingerprint.phast;
        if (modification.phast) {
            modification.phast = this.updatePhastLosses(modification.phast, modification.phast.lossDataUnits);
        }
        if (modification.scenarioOverrides) {
            const overrides = modification.scenarioOverrides as PHAST;
            modification.scenarioOverrides = this.updatePhastLosses(overrides, overrides.lossDataUnits ?? baselineLossDataUnits);
        }
        if (copyMatchedFingerprint) {
            modification.legacyCopyFingerprint = { ...modification.legacyCopyFingerprint, phast: fingerprintLegacyCopy(modification).phast };
        }
    }

    /**
     * Older or imported wall/extended surface losses can have no name (WallLoss.name and
     * ExtendedSurface.name are optional). getWallLossForm() requires name, so an unnamed
     * loss fails validation and is silently dropped from summed totals. Backfill it once
     * here so saved data always has a name going forward.
     */
    updateLossNames(phast: PHAST): PHAST {
        if (phast.losses && phast.losses.wallLosses && phast.losses.wallLosses.length > 0) {
            phast.losses.wallLosses.forEach((loss, index) => {
                if (!loss.name) {
                    loss.name = 'Loss #' + (index + 1);
                }
            });
        }
        if (phast.losses && phast.losses.extendedSurfaces && phast.losses.extendedSurfaces.length > 0) {
            phast.losses.extendedSurfaces.forEach((loss, index) => {
                if (!loss.name) {
                    loss.name = 'Loss #' + (index + 1);
                }
            });
        }
        return phast;
    }

    updateMoistureInAirCombustion(phast: PHAST): PHAST {
        if (phast.losses && phast.losses.flueGasLosses && phast.losses.flueGasLosses.length > 0) {
            phast.losses.flueGasLosses.forEach(fg => {
                if (fg.flueGasByMass && fg.flueGasByMass['moistureInAirComposition']) {
                    fg.flueGasByMass.moistureInAirCombustion = fg.flueGasByMass['moistureInAirComposition'];
                } else if (fg.flueGasByMass && !fg.flueGasByMass.moistureInAirCombustion) {
                    fg.flueGasByMass.moistureInAirCombustion = 0;
                } else if (fg.flueGasByVolume && !fg.flueGasByVolume.moistureInAirCombustion) {
                    fg.flueGasByVolume.moistureInAirCombustion = 0;
                }
            });
        }
        return phast;
    }

    updateFlueGas(phast: PHAST, lossDataUnits: string): PHAST {
        if (phast.losses && phast.losses.flueGasLosses && phast.losses.flueGasLosses.length > 0) {
            phast.losses.flueGasLosses.forEach(fg => {
                if (fg.flueGasByMass && fg.flueGasByMass['ambientAirTemp'] === undefined) {
                    fg.flueGasByMass = this.setAmbientAirTemp(lossDataUnits, fg.flueGasByMass);
                }
                if (fg.flueGasByVolume && fg.flueGasByVolume['ambientAirTemp'] === undefined) {
                    fg.flueGasByVolume = this.setAmbientAirTemp(lossDataUnits, fg.flueGasByVolume);
                }
            });
        }
        return phast;
    }

    setAmbientAirTemp(unitsOfMeasure: string, fg: FlueGasByMass | FlueGasByVolume) {
        let ambientAirTemp: number = 60;
        if (unitsOfMeasure == 'Metric') {
            ambientAirTemp = this.convertUnitsService.value(ambientAirTemp).from('F').to('C');
            ambientAirTemp = Number(ambientAirTemp.toFixed(2));
        }
        fg.ambientAirTemp = ambientAirTemp;
        return fg;
    }

    updateEnergyInputExhaustGasLoss(phast: PHAST): PHAST {
        if (phast.losses && phast.losses.energyInputExhaustGasLoss && phast.losses.energyInputExhaustGasLoss.length > 0) {
            phast.losses.energyInputExhaustGasLoss.forEach(input => {
                if (!input.availableHeat) {
                    input.availableHeat = 100;
                }
            });
        }
        return phast;
    }

    updateSSMT(assessment: Assessment): Assessment {
        assessment.appVersion = environment.version;
        assessment.ssmt = this.updateHeaders(assessment.ssmt);
        assessment.ssmt = this.updateBoiler(assessment.ssmt);
        if (assessment.ssmt.modifications) {
            assessment.ssmt.modifications.forEach(mod => {
                if (!mod.modificationId) {
                    mod.modificationId = getNewIdString();
                }
                mod.ssmt = this.updateHeaders(mod.ssmt);
                mod.ssmt = this.updateBoiler(mod.ssmt);
            })
        };
        return assessment;
    }

    updateHeaders(ssmt: SSMT) {
        if (ssmt.headerInput.highPressureHeader == undefined && ssmt.headerInput.highPressure != undefined) {
            ssmt.headerInput.highPressureHeader = ssmt.headerInput.highPressure;
        }
        if (ssmt.headerInput.mediumPressureHeader == undefined && ssmt.headerInput.mediumPressure != undefined) {
            ssmt.headerInput.mediumPressureHeader = ssmt.headerInput.mediumPressure;
        }
        if (ssmt.headerInput.lowPressureHeader == undefined && ssmt.headerInput.lowPressure != undefined) {
            ssmt.headerInput.lowPressureHeader = ssmt.headerInput.lowPressure;
        }
        return ssmt;
    }

    /**
     * Update Boiler Input to match changes added for Saturated Properties calculated inputs and results
     * Version 1.6.5 Adds three properties to Boiler Input: steamQuality, pressureOrTemperature, saturatedPressure. 
    */
    updateBoiler(ssmt: SSMT) {
        if (ssmt.boilerInput) {
            if (ssmt.boilerInput.steamQuality === undefined) {
                ssmt.boilerInput.steamQuality = SteamQuality.SUPERHEATED;
            }
            if (ssmt.boilerInput.pressureOrTemperature === undefined) {
                ssmt.boilerInput.pressureOrTemperature = SteamPressureOrTemp.TEMPERATURE;
            }
            if (ssmt.boilerInput.steamTemperature === undefined) {
                ssmt.boilerInput.steamTemperature = 212;
            }
            if (ssmt.boilerInput.saturatedPressure === undefined) {
                let defaultSaturatedPressure = 0;
                if (ssmt.headerInput && ssmt.headerInput.highPressureHeader?.pressure !== undefined) {
                    defaultSaturatedPressure = ssmt.headerInput.highPressureHeader.pressure;
                }
                ssmt.boilerInput.saturatedPressure = defaultSaturatedPressure;
            }
            if (ssmt.boilerInput.sendBlowdownToDeaerator === undefined) {
                ssmt.boilerInput.sendBlowdownToDeaerator = false;
            }
        }
        return ssmt;
    }

    updateTreasureHunt(assessment: Assessment, settings?: Settings): Assessment {
        assessment.appVersion = environment.version;
        if (assessment.treasureHunt) {
            if (assessment.treasureHunt.lightingReplacements) {
                assessment.treasureHunt.lightingReplacements.forEach(replacement => {
                    replacement = this.updateLightingReplacementTreasureHunt(replacement);
                    replacement.opportunityType = Treasure.lightingReplacement;
                });
            }
            if (assessment.treasureHunt.opportunitySheets) {
                assessment.treasureHunt.opportunitySheets.forEach(opportunity => {
                    opportunity.opportunityType = Treasure.opportunitySheet;
                });
            }
            if (assessment.treasureHunt.replaceExistingMotors) {
                assessment.treasureHunt.replaceExistingMotors.forEach(opportunity => {
                    opportunity.opportunityType = Treasure.replaceExisting;
                });
            }
            if (assessment.treasureHunt.motorDrives) {
                assessment.treasureHunt.motorDrives.forEach(opportunity => {
                    opportunity.opportunityType = Treasure.motorDrive;
                });
            }
            if (assessment.treasureHunt.naturalGasReductions) {
                assessment.treasureHunt.naturalGasReductions.forEach(opportunity => {
                    opportunity.opportunityType = Treasure.naturalGasReduction;
                });
            }
            if (assessment.treasureHunt.electricityReductions) {
                assessment.treasureHunt.electricityReductions.forEach(opportunity => {
                    opportunity = this.updateElectricityReductionTreasureHunt(opportunity, assessment.treasureHunt.existingDataUnits);
                    opportunity.opportunityType = Treasure.electricityReduction;
                });
            }
            if (assessment.treasureHunt.compressedAirReductions) {
                assessment.treasureHunt.compressedAirReductions.forEach(opportunity => {
                    opportunity = this.updateCompressedAirReductionTreasureHunt(opportunity);
                    opportunity.opportunityType = Treasure.compressedAir;
                });
            }
            if (assessment.treasureHunt.compressedAirPressureReductions) {
                assessment.treasureHunt.compressedAirPressureReductions.forEach(opportunity => {
                    opportunity = this.updateCompressedAirPressureReductionTreasureHunt(opportunity);
                    opportunity.opportunityType = Treasure.compressedAirPressure;
                });
            }
            if (assessment.treasureHunt.heatCascadingOpportunities) {
                assessment.treasureHunt.heatCascadingOpportunities.forEach(opportunity => {
                    opportunity = this.updateHeatCascadingTreasureHunt(opportunity);
                    opportunity.opportunityType = Treasure.heatCascading;
                });
            }
            if (assessment.treasureHunt.waterReductions) {
                assessment.treasureHunt.waterReductions.forEach(opportunity => {
                    let unitsOfMeasure: string = settings ? settings.unitsOfMeasure : assessment.treasureHunt.existingDataUnits;
                    this.updateWaterReductionTreasureHunt(opportunity, unitsOfMeasure);
                    opportunity.opportunityType = Treasure.waterReduction;
                });
            }
            if (assessment.treasureHunt.steamReductions) {
                assessment.treasureHunt.steamReductions.forEach(opportunity => {
                    opportunity.opportunityType = Treasure.steamReduction;
                });
            }
            if (assessment.treasureHunt.pipeInsulationReductions) {
                assessment.treasureHunt.pipeInsulationReductions.forEach(opportunity => {
                    opportunity.opportunityType = Treasure.pipeInsulation;
                });
            }
            if (assessment.treasureHunt.tankInsulationReductions) {
                assessment.treasureHunt.tankInsulationReductions.forEach(opportunity => {
                    opportunity.opportunityType = Treasure.tankInsulation;
                });
            }
            if (assessment.treasureHunt.airLeakSurveys) {
                assessment.treasureHunt.airLeakSurveys.forEach(opportunity => {
                    opportunity = this.updateAirLeakSurveyTreasureHunt(opportunity);
                    opportunity.opportunityType = Treasure.airLeak;
                });
            }
            if (assessment.treasureHunt.powerFactorCorrectionOpportunities) {
                assessment.treasureHunt.powerFactorCorrectionOpportunities.forEach(opportunity => {
                    this.updatePowerFactorCorrectionTreasureHunt(opportunity);
                    opportunity.opportunityType = Treasure.powerFactorCorrection;
                });
            }

        }
        return assessment;
    }

    /**
     * Field names for month properties were updated in v1.6.6 (issue 7922). Original fields were numbered inputs conditionally displayed where each would represent different controls. 
     * They are now mapped to named properties. See calculator form input table for details.
     * @param powerFactorCorrectionTreasureHunt 
     * 
     */
    updatePowerFactorCorrectionTreasureHunt(powerFactorCorrectionTreasureHunt: PowerFactorCorrectionTreasureHunt): any {
        if (powerFactorCorrectionTreasureHunt.inputData) {
            const billedForDemand = powerFactorCorrectionTreasureHunt.inputData['billedForDemand'];
            const adjustedOrActual = powerFactorCorrectionTreasureHunt.inputData['adjustedOrActual'];
            powerFactorCorrectionTreasureHunt.inputData.monthyInputs = powerFactorCorrectionTreasureHunt.inputData.monthyInputs?.map(month => {

                let migratedMonth: MonthyInputs = {
                    month: month.month,
                    pfAdjustedDemand: undefined,
                    actualDemand: undefined,
                    powerFactor: undefined
                };
                if (!('pfAdjustedDemand' in month)) {
                    // * we are looking at legacy data, migrate fields

                    if (billedForDemand == BilledForDemand.REAL_POWER && adjustedOrActual == AdjustedOrActual.POWER_FACTOR) {
                        migratedMonth.pfAdjustedDemand = month['input1'];
                        migratedMonth.powerFactor = month['input2'];
                    }

                    if (billedForDemand == BilledForDemand.REAL_POWER && adjustedOrActual == AdjustedOrActual.ACTUAL_DEMAND) {
                        migratedMonth.actualDemand = month['input1'];
                        migratedMonth.powerFactor = month['input2'];
                    }

                    if (billedForDemand == BilledForDemand.REAL_POWER && adjustedOrActual == AdjustedOrActual.BOTH) {
                        migratedMonth.actualDemand = month['input1'];
                        migratedMonth.powerFactor = month['input2'];
                        migratedMonth.pfAdjustedDemand = month['input3'];
                    }

                    if (billedForDemand == BilledForDemand.APPARENT_POWER && adjustedOrActual == AdjustedOrActual.POWER_FACTOR) {
                        migratedMonth.pfAdjustedDemand = month['input1'];
                        migratedMonth.powerFactor = month['input2'];
                    }

                    if (billedForDemand == BilledForDemand.APPARENT_POWER && adjustedOrActual == AdjustedOrActual.ACTUAL_DEMAND) {
                        migratedMonth.pfAdjustedDemand = month['input1'];
                        migratedMonth.actualDemand = month['input2'];
                    }

                    migratedMonth.month = month['month'];
                } else {
                    migratedMonth = month;
                }
                return migratedMonth;
            });
        }

        return powerFactorCorrectionTreasureHunt;
    }

    updateLightingReplacementTreasureHunt(lightingReplacementTreasureHunt: LightingReplacementTreasureHunt): LightingReplacementTreasureHunt {
        if (lightingReplacementTreasureHunt.baseline) {
            lightingReplacementTreasureHunt.baseline.forEach(replacement => {
                replacement = this.updateLightingReplacement(replacement);
            });
        }
        if (lightingReplacementTreasureHunt.modifications) {
            lightingReplacementTreasureHunt.modifications.forEach(replacement => {
                replacement = this.updateLightingReplacement(replacement);
            });
        }
        return lightingReplacementTreasureHunt;
    }


    updateLightingReplacement(lightingReplacement: LightingReplacementData): LightingReplacementData {
        if (lightingReplacement.ballastFactor == undefined) {
            lightingReplacement.ballastFactor = 1;
        }
        if (lightingReplacement.lumenDegradationFactor == undefined) {
            lightingReplacement.lumenDegradationFactor = 1;
        }
        if (lightingReplacement.coefficientOfUtilization == undefined) {
            lightingReplacement.coefficientOfUtilization = 1;
        }
        if (lightingReplacement.category == undefined) {
            lightingReplacement.category = 0;
        }
        return lightingReplacement;
    }

    updateCompressedAirPressureReductionTreasureHunt(compressedAirPressureReductionTreasureHunt: CompressedAirPressureReductionTreasureHunt): CompressedAirPressureReductionTreasureHunt {
        if (compressedAirPressureReductionTreasureHunt.baseline) {
            compressedAirPressureReductionTreasureHunt.baseline.forEach(reduction => {
                reduction = this.updateCompressedAirPressureReduction(reduction);
            });
        }
        if (compressedAirPressureReductionTreasureHunt.modification) {
            compressedAirPressureReductionTreasureHunt.modification.forEach(reduction => {
                reduction = this.updateCompressedAirPressureReduction(reduction);
            });
        }
        return compressedAirPressureReductionTreasureHunt;
    }

    updateCompressedAirReductionTreasureHunt(compressedAirReductionTreasureHunt: CompressedAirReductionTreasureHunt): CompressedAirReductionTreasureHunt {
        if (compressedAirReductionTreasureHunt.baseline) {
            compressedAirReductionTreasureHunt.baseline.forEach(reduction => {
                reduction = this.updateCompressedAirReduction(reduction);
            });
        }
        if (compressedAirReductionTreasureHunt.modification) {
            compressedAirReductionTreasureHunt.modification.forEach(reduction => {
                reduction = this.updateCompressedAirReduction(reduction);
            });
        }
        return compressedAirReductionTreasureHunt;
    }

    updateAirLeakSurveyTreasureHunt(airLeakSurveyTreasureHunt: AirLeakSurveyTreasureHunt): AirLeakSurveyTreasureHunt {
        if (airLeakSurveyTreasureHunt.airLeakSurveyInput && airLeakSurveyTreasureHunt.airLeakSurveyInput.compressedAirLeakSurveyInputVec) {
            airLeakSurveyTreasureHunt.airLeakSurveyInput.compressedAirLeakSurveyInputVec.forEach(airLeak => {
                airLeak = this.updateAirLeakSurvey(airLeak, airLeakSurveyTreasureHunt.airLeakSurveyInput.facilityCompressorData);
            });
        }
        return airLeakSurveyTreasureHunt;
    }



    updateCompressedAirPressureReduction(compressedAirPressureReduction: CompressedAirPressureReductionData): CompressedAirPressureReductionData {
        if (compressedAirPressureReduction.powerType === undefined) {
            compressedAirPressureReduction.powerType = 'Measured';
        }
        return compressedAirPressureReduction;
    }

    updateCompressedAirReduction(compressedAirReductionData: CompressedAirReductionData): CompressedAirReductionData {
        if (compressedAirReductionData.bagMethodData && (compressedAirReductionData.bagMethodData['height'] !== undefined || compressedAirReductionData.bagMethodData['diameter'] !== undefined)) {
            // todo commenting this out because we currently have no way to access settings here
            // Retrieve assessment settings from settingsDb based on settingsId
            // const settings: Settings = this.settingsDbService.getByAssessmentId(assessment);
            // const height = compressedAirReductionData.bagMethodData['height'];
            // const diameter = compressedAirReductionData.bagMethodData['diameter'];
            // if (height !== undefined && diameter !== undefined) {
            //     compressedAirReductionData.bagMethodData.bagVolume = Math.PI * height * Math.pow(diameter / 2, 2);
            //     if (settings.unitsOfMeasure === 'Metric') {
            //         compressedAirReductionData.bagMethodData.bagVolume = this.convertUnitsService.value(compressedAirReductionData.bagMethodData.bagVolume).from('cm3').to('L');
            //     } else {
            //         compressedAirReductionData.bagMethodData.bagVolume = this.convertUnitsService.value(compressedAirReductionData.bagMethodData.bagVolume).from('in3').to('gal');
            //     }
            // } else {
            //     compressedAirReductionData.bagMethodData.bagVolume = 0;
            // }
            compressedAirReductionData.bagMethodData.bagVolume = 0;
            compressedAirReductionData.bagMethodData.bagFillTime = compressedAirReductionData.bagMethodData['fillTime'] ? compressedAirReductionData.bagMethodData['fillTime'] : 0;
            compressedAirReductionData.bagMethodData.operatingTime = compressedAirReductionData.hoursPerYear;
        }
        return compressedAirReductionData;
    }


    updateAirLeakSurvey(airLeakSurveyData: AirLeakSurveyData, facilityCompressorData: FacilityCompressorData): AirLeakSurveyData {
        if (airLeakSurveyData.bagMethodData && (airLeakSurveyData.bagMethodData['height'] !== undefined || airLeakSurveyData.bagMethodData['diameter'] !== undefined)) {
            airLeakSurveyData.bagMethodData.bagVolume = 0;
            airLeakSurveyData.bagMethodData.bagFillTime = airLeakSurveyData.bagMethodData['fillTime'] ? airLeakSurveyData.bagMethodData['fillTime'] : 0;
            airLeakSurveyData.bagMethodData.operatingTime = facilityCompressorData.hoursPerYear;
        }
        return airLeakSurveyData;
    }


    updateHeatCascadingTreasureHunt(heatCascadingTH: HeatCascadingTreasureHunt): HeatCascadingTreasureHunt {
        if (heatCascadingTH) {
            if (heatCascadingTH.inputData && heatCascadingTH.inputData['priFuelHV']) {
                heatCascadingTH.inputData.fuelHV = heatCascadingTH.inputData['priFuelHV'];
            }
            if (heatCascadingTH.inputData && heatCascadingTH.inputData['secFuelCost']) {
                heatCascadingTH.inputData.fuelCost = heatCascadingTH.inputData['secFuelCost'];
            }
        }
        return heatCascadingTH;
    }

    updateWaterReductionTreasureHunt(waterReductionTH: WaterReductionTreasureHunt, unitsOfMeasure?: string): WaterReductionTreasureHunt {
        waterReductionTH.baseline?.forEach(reduction => this.updateWaterReduction(reduction, unitsOfMeasure));
        waterReductionTH.modification?.forEach(reduction => this.updateWaterReduction(reduction, unitsOfMeasure));
        return waterReductionTH;
    }

    updateWaterReduction(reduction: LegacyWaterReductionData, unitsOfMeasure?: string): WaterReductionData {
        let isLegacyMetric: boolean = reduction.calculatorType === undefined && unitsOfMeasure == 'Metric';
        let updatedReduction: WaterReductionData = this.updateWaterReductionCalculatorType(reduction);
        if (isLegacyMetric) {
            this.updateWaterReductionLegacyMetric(updatedReduction);
        }
        return updatedReduction;
    }

    updateWaterReductionCalculatorType(reduction: LegacyWaterReductionData): WaterReductionData {
        if (reduction.calculatorType === undefined) {
            reduction.calculatorType = reduction.isWastewater ? 'wastewater' : 'water';
        }
        delete reduction.isWastewater;
        return reduction as WaterReductionData;
    }

    updateWaterReductionLegacyMetric(reduction: WaterReductionData): WaterReductionData {
        let galToLiters = (gallons: number) => Number(this.convertUnitsService.value(gallons).from('gal').to('L').toFixed(3));
        let galToCubicMeters = (gallons: number) => Number(this.convertUnitsService.value(gallons).from('gal').to('m3').toFixed(3));
        if (reduction.meteredFlowMethodData?.meterReading === galToCubicMeters(100)) {
            reduction.meteredFlowMethodData.meterReading = galToLiters(100);
        }
        if (reduction.volumeMeterMethodData?.finalMeterReading === galToCubicMeters(5842)) {
            reduction.volumeMeterMethodData.finalMeterReading = galToLiters(5842);
        }
        if (reduction.volumeMeterMethodData?.initialMeterReading === galToCubicMeters(4235)) {
            reduction.volumeMeterMethodData.initialMeterReading = galToLiters(4235);
        }
        if (reduction.bucketMethodData?.bucketVolume === galToCubicMeters(10)) {
            reduction.bucketMethodData.bucketVolume = galToLiters(10);
        }
        if (reduction.waterCost != undefined) {
            reduction.waterCost = Number((reduction.waterCost / 1000).toPrecision(12));
        }
        return reduction;
    }

    updateElectricityReductionTreasureHunt(electricityReductionTreasureHunt: ElectricityReductionTreasureHunt, settingTH: string): ElectricityReductionTreasureHunt {
        if (electricityReductionTreasureHunt.baseline) {
            electricityReductionTreasureHunt.baseline.forEach(reduction => {
                reduction = this.updateElectricityReduction(reduction, settingTH);
            });
        }
        if (electricityReductionTreasureHunt.modification) {
            electricityReductionTreasureHunt.modification.forEach(reduction => {
                reduction = this.updateElectricityReduction(reduction, settingTH);
            });
        }
        return electricityReductionTreasureHunt;
    }

    updateElectricityReduction(electricityReduction: ElectricityReductionData, settingTH: string): ElectricityReductionData {
        if (electricityReduction.userSelectedHP === undefined) {
            if (settingTH === 'Metric') {
                electricityReduction.userSelectedHP = false;
            } else if (settingTH === 'Imperial') {
                electricityReduction.userSelectedHP = true;
            }
        }
        return electricityReduction;
    }
}
