import { Injectable } from '@angular/core';
import { Assessment } from '../shared/models/assessment';
import * as _ from 'lodash';
import { NgxIndexedDBService } from 'ngx-indexed-db';
import { BehaviorSubject, firstValueFrom, map, mergeMap, Observable } from 'rxjs';
import { AssessmentStoreMeta, SettingsStoreMeta } from './dbConfig';
import { UpdateDataService } from '../shared/helper-services/update-data.service';
import { environment } from '../../environments/environment';
import { CalculatorDbService } from './calculator-db.service';
import { Calculator } from '../shared/models/calculators';
import { DiagramIdbService } from './diagram-idb.service';
import { Diagram } from '../shared/models/diagram';
import { Settings } from '../shared/models/settings';
import { migratePumpEfficiencies } from '../shared/pump-efficiency';
declare const packageJson;

@Injectable()
export class AssessmentDbService {

  allAssessments: Array<Assessment>;
  dbAssessments: BehaviorSubject<Array<Assessment>>;
  storeName: string = AssessmentStoreMeta.store;

  constructor(
    private dbService: NgxIndexedDBService, private updateDataService: UpdateDataService, private calculatorDbService: CalculatorDbService,
    private diagramIdbService: DiagramIdbService) {
      this.dbAssessments = new BehaviorSubject<Array<Assessment>>([]);
  }
  
  async setAll(assessments?: Array<Assessment>) {
    if (assessments) {
      this.allAssessments = assessments;
    } else {
      this.allAssessments = await firstValueFrom(this.getAllAssessments());
    }
    this.dbAssessments.next(this.allAssessments);
  }

  /**
   * Replaces one assessment in the cache with a copy of the saved object, without re-reading the whole store.
   * Copied so cache consumers never share an object with the assessment a component is editing.
   */
  upsertInCache(assessment: Assessment) {
    const cachedAssessment: Assessment = _.cloneDeep(assessment);
    const assessments: Assessment[] = this.allAssessments ?? [];
    const cachedIndex: number = assessments.findIndex((cached: Assessment) => cached.id === assessment.id);
    const updatedAssessments: Assessment[] = [...assessments];
    if (cachedIndex === -1) {
      updatedAssessments.push(cachedAssessment);
    } else {
      updatedAssessments[cachedIndex] = cachedAssessment;
    }
    this.allAssessments = updatedAssessments;
    this.dbAssessments.next(this.allAssessments);
  }

  getAllAssessments(): Observable<Assessment[]> {
    return this.dbService.getAll(this.storeName).pipe(
      mergeMap(async (assessments: Array<Assessment>) => {
        const needsUpdate: boolean = assessments.some((assessment: Assessment) => assessment.appVersion !== environment.version);
        const allSettings: Settings[] = needsUpdate
          ? await firstValueFrom(this.dbService.getAll<Settings>(SettingsStoreMeta.store))
          : [];
        for (const assessment of assessments) {
          const versionChanged = assessment.appVersion !== environment.version;
          // Same-version imports can still contain legacy pump efficiencies.
          const pumpMigration = assessment.type === 'PSAT' && migratePumpEfficiencies(assessment.psat);
          if (versionChanged) {
            const settingsForAssessment: Settings = allSettings.find((settings: Settings) => settings.assessmentId === assessment.id);
            this.updateDataService.updateAssessmentVersion(assessment, settingsForAssessment);
            let assessmentCalculators: Calculator = this.calculatorDbService.getByAssessmentId(assessment.id);
            let updatedAssessmentCalculators = this.updateDataService.updateAssessmentCalculatorVersion(assessmentCalculators);
            if (updatedAssessmentCalculators) {
              this.calculatorDbService.saveAssessmentCalculator(assessment, updatedAssessmentCalculators);
            }
          }
          if (versionChanged || pumpMigration) {
            await Promise.all([
              firstValueFrom(this.updateWithObservable(assessment)),
              this.updateWaterDiagramIfPresent(assessment)
            ]);
          }
        }
        return assessments;
      }));
  }

  private async updateWaterDiagramIfPresent(assessment: Assessment): Promise<void> {
    if (assessment.type === 'Water' && assessment.diagramId) {
      const diagram: Diagram = await firstValueFrom(this.diagramIdbService.getByIdAsync(assessment.diagramId));
      if (diagram) {
        this.updateDataService.updateWaterDiagram(diagram);
        await firstValueFrom(this.diagramIdbService.updateWithObservable(diagram));
      }
    }
  }

  findById(id: number): Assessment {
    let selectedAssessment: Assessment = _.find(this.allAssessments, (assessment) => { return assessment.id === id; });
    return selectedAssessment;
  }

  getByDirectoryId(id: number): Array<Assessment> {
    let selectedAssessments: Array<Assessment> = _.filter(this.allAssessments, (assessment) => { return assessment.directoryId === id; });
    return selectedAssessments;
  }

  getExample(exampleType: string): Assessment {
    let example: Assessment = this.allAssessments.find(assessment => {
      return assessment.isExample == true && assessment.type == exampleType;
    });
    return example;
  }

  addWithObservable(assessment: Assessment): Observable<any> {
    assessment.createdDate = new Date();
    assessment.modifiedDate = new Date();
    return this.dbService.add(this.storeName, assessment);
  }

  deleteByIdWithObservable(assessmentId: number): Observable<any> {
    return this.dbService.delete(this.storeName, assessmentId);
  }

  bulkDeleteWithObservable(assessmentIds: Array<number>): Observable<any> {
    // ngx-indexed-db returns Array<Array<T>>
    return this.dbService.bulkDelete(this.storeName, assessmentIds);
  }

  
  clearAllWithObservable(): Observable<any> {
    // ngx-indexed-db returns Array<Array<T>>
    return this.dbService.clear(this.storeName);
  }

  updateWithObservable(assessment: Assessment): Observable<Assessment> {
    assessment.modifiedDate = new Date();
    return this.dbService.update(this.storeName, assessment);
  }

}
