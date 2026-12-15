import { Injectable } from '@angular/core';
import { NgxIndexedDBService } from 'ngx-indexed-db';
import { BehaviorSubject, firstValueFrom, map, Observable } from 'rxjs';
import { GasLoadChargeMaterial } from '../shared/models/materials';
import { GasLoadMaterialStoreMeta } from './dbConfig';

@Injectable()
export class GasLoadMaterialDbService {
  storeName: string = GasLoadMaterialStoreMeta.store;
  dbGasLoadChargeMaterials: BehaviorSubject<Array<GasLoadChargeMaterial>>;

  constructor(private dbService: NgxIndexedDBService
  ) {
    this.dbGasLoadChargeMaterials = new BehaviorSubject<Array<GasLoadChargeMaterial>>([]);
  }

  insertDefaultMaterials(defaultMaterials: Array<GasLoadChargeMaterial>): Observable<number[]> {
    return this.dbService.bulkAdd(this.storeName, defaultMaterials);
  }

  getAllCustomMaterials(): Observable<Array<GasLoadChargeMaterial>> {
    return this.dbService.getAll(this.storeName).pipe(
      map((materials: GasLoadChargeMaterial[]) => materials.filter((material: GasLoadChargeMaterial) => !material.isDefault))
    );
  }

  getAllWithObservable(): Observable<Array<GasLoadChargeMaterial>> {
    return this.dbService.getAll(this.storeName);
  }

  getByIdWithObservable(materialId: number): Observable<GasLoadChargeMaterial> {
    return this.dbService.getByKey(this.storeName, materialId);
  }

  addWithObservable(material: GasLoadChargeMaterial): Observable<GasLoadChargeMaterial> {
    return this.dbService.add(this.storeName, material);
  }

  deleteByIdWithObservable(materialId: number): Observable<Array<GasLoadChargeMaterial>> {
    return this.dbService.delete(this.storeName, materialId);
  }

  updateWithObservable(material: GasLoadChargeMaterial): Observable<GasLoadChargeMaterial> {
    return this.dbService.update(this.storeName, material);
  }

  clearGasLoadChargeMaterial(): Observable<boolean> {
    //this clears the suite db items as well
    return this.dbService.clear(this.storeName);
  }

  async deleteAllCustomMaterials(): Promise<boolean> {
    const materials: Array<GasLoadChargeMaterial> = await firstValueFrom(this.dbService.getAll(this.storeName));
    const customMaterials: Array<GasLoadChargeMaterial> = materials.filter((material: GasLoadChargeMaterial) => !material.isDefault);
    for (const material of customMaterials) {
      await firstValueFrom(this.deleteByIdWithObservable(material.id));
    }
    await this.setAllMaterialsFromDb();
    return true;
  }

  /** Refreshes `dbGasLoadChargeMaterials` from the database. */
  async setAllMaterialsFromDb(): Promise<void> {
    const allMaterials: Array<GasLoadChargeMaterial> = await firstValueFrom(this.getAllWithObservable());
    this.dbGasLoadChargeMaterials.next(allMaterials);
  }

  /**
   * Saves a material and refreshes `dbGasLoadChargeMaterials`.
   * @returns the new material's id
   */
  async addMaterial(material: GasLoadChargeMaterial): Promise<number> {
    const inserted: GasLoadChargeMaterial = await firstValueFrom(this.addWithObservable(material));
    await this.setAllMaterialsFromDb();
    return inserted.id;
  }
}
