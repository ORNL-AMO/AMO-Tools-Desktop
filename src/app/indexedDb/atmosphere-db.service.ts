import { Injectable } from '@angular/core';
import { NgxIndexedDBService } from 'ngx-indexed-db';
import { BehaviorSubject, Observable, firstValueFrom, map } from 'rxjs';
import { AtmosphereSpecificHeat } from '../shared/models/materials';
import { AtmosphereStoreMeta } from './dbConfig';

@Injectable()
export class AtmosphereDbService {
  storeName: string = AtmosphereStoreMeta.store;
  dbAtmospherSpecificHeatMaterials: BehaviorSubject<Array<AtmosphereSpecificHeat>>;

  constructor(private dbService: NgxIndexedDBService
  ) {
    this.dbAtmospherSpecificHeatMaterials = new BehaviorSubject<Array<AtmosphereSpecificHeat>>([]);
  }

  insertDefaultMaterials(defaultMaterials: Array<AtmosphereSpecificHeat>): Observable<number[]> {
    return this.dbService.bulkAdd(this.storeName, defaultMaterials);
  }

  getAllCustomMaterials(): Observable<Array<AtmosphereSpecificHeat>> {
    return this.dbService.getAll(this.storeName).pipe(
      map((materials: AtmosphereSpecificHeat[]) => materials.filter((material: AtmosphereSpecificHeat) => !material.isDefault))
    );
  }

  getAllWithObservable(): Observable<Array<AtmosphereSpecificHeat>> {
    return this.dbService.getAll(this.storeName);
  }

  getByIdWithObservable(materialId: number): Observable<AtmosphereSpecificHeat> {
    return this.dbService.getByKey(this.storeName, materialId);
  }

  addWithObservable(material: AtmosphereSpecificHeat): Observable<AtmosphereSpecificHeat> {
    return this.dbService.add(this.storeName, material);
  }

  deleteByIdWithObservable(materialId: number): Observable<Array<AtmosphereSpecificHeat>> {
    return this.dbService.delete(this.storeName, materialId);
  }

  updateWithObservable(material: AtmosphereSpecificHeat): Observable<AtmosphereSpecificHeat> {
    return this.dbService.update(this.storeName, material);
  }

  clearAtmosphereSpecificHeat(): Observable<boolean> {
    //this clears the suite db items as well
    return this.dbService.clear(this.storeName);
  }
  async deleteAllCustomMaterials(): Promise<boolean> {
    const materials: Array<AtmosphereSpecificHeat> = await firstValueFrom(this.dbService.getAll(this.storeName));
    const customMaterials: Array<AtmosphereSpecificHeat> = materials.filter((material: AtmosphereSpecificHeat) => !material.isDefault);
    for (const material of customMaterials) {
      await firstValueFrom(this.deleteByIdWithObservable(material.id));
    }
    await this.setAllMaterialsFromDb();
    return true;
  }

  /** Refreshes `dbAtmospherSpecificHeatMaterials` from the database. */
  async setAllMaterialsFromDb(): Promise<void> {
    const allMaterials: Array<AtmosphereSpecificHeat> = await firstValueFrom(this.getAllWithObservable());
    this.dbAtmospherSpecificHeatMaterials.next(allMaterials);
  }

  /**
   * Saves a material and refreshes `dbAtmospherSpecificHeatMaterials`.
   * @returns the new material's id
   */
  async addMaterial(material: AtmosphereSpecificHeat): Promise<number> {
    const inserted: AtmosphereSpecificHeat = await firstValueFrom(this.addWithObservable(material));
    await this.setAllMaterialsFromDb();
    return inserted.id;
  }
}
