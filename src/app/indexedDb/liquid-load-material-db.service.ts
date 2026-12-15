import { Injectable } from '@angular/core';
import { NgxIndexedDBService } from 'ngx-indexed-db';
import { BehaviorSubject, firstValueFrom, map, Observable } from 'rxjs';
import { LiquidLoadChargeMaterial } from '../shared/models/materials';
import { LiquidLoadMaterialStoreMeta } from './dbConfig';

@Injectable()
export class LiquidLoadMaterialDbService {
  storeName: string = LiquidLoadMaterialStoreMeta.store;
  dbLiquidLoadChargeMaterials: BehaviorSubject<Array<LiquidLoadChargeMaterial>>;

  constructor(private dbService: NgxIndexedDBService) {
    this.dbLiquidLoadChargeMaterials = new BehaviorSubject<Array<LiquidLoadChargeMaterial>>([]);
  }

  insertDefaultMaterials(defaultMaterials: Array<LiquidLoadChargeMaterial>): Observable<number[]> {
    return this.dbService.bulkAdd(this.storeName, defaultMaterials);
  }

  getAllCustomMaterials(): Observable<Array<LiquidLoadChargeMaterial>> {
    return this.dbService.getAll(this.storeName).pipe(
      map((materials: LiquidLoadChargeMaterial[]) => materials.filter((material: LiquidLoadChargeMaterial) => !material.isDefault))
    );
  }

  getAllWithObservable(): Observable<Array<LiquidLoadChargeMaterial>> {
    return this.dbService.getAll(this.storeName);
  }

  getByIdWithObservable(materialId: number): Observable<LiquidLoadChargeMaterial> {
    return this.dbService.getByKey(this.storeName, materialId);
  }

  addWithObservable(material: LiquidLoadChargeMaterial): Observable<LiquidLoadChargeMaterial> {
    return this.dbService.add(this.storeName, material);
  }

  deleteByIdWithObservable(materialId: number): Observable<Array<LiquidLoadChargeMaterial>> {
    return this.dbService.delete(this.storeName, materialId);
  }

  updateWithObservable(material: LiquidLoadChargeMaterial): Observable<LiquidLoadChargeMaterial> {
    return this.dbService.update(this.storeName, material);
  }

  clearLiquidLoadChargeMaterial(): Observable<boolean> {
    //this clears the suite db items as well
    return this.dbService.clear(this.storeName);
  }

  async deleteAllCustomMaterials(): Promise<boolean> {
    const materials: Array<LiquidLoadChargeMaterial> = await firstValueFrom(this.dbService.getAll(this.storeName));
    const customMaterials: Array<LiquidLoadChargeMaterial> = materials.filter((material: LiquidLoadChargeMaterial) => !material.isDefault);
    for (const material of customMaterials) {
      await firstValueFrom(this.deleteByIdWithObservable(material.id));
    }
    await this.setAllMaterialsFromDb();
    return true;
  }

  /** Refreshes `dbLiquidLoadChargeMaterials` from the database. */
  async setAllMaterialsFromDb(): Promise<void> {
    const allMaterials: Array<LiquidLoadChargeMaterial> = await firstValueFrom(this.getAllWithObservable());
    this.dbLiquidLoadChargeMaterials.next(allMaterials);
  }

  /**
   * Saves a material and refreshes `dbLiquidLoadChargeMaterials`.
   * @returns the new material's id
   */
  async addMaterial(material: LiquidLoadChargeMaterial): Promise<number> {
    const inserted: LiquidLoadChargeMaterial = await firstValueFrom(this.addWithObservable(material));
    await this.setAllMaterialsFromDb();
    return inserted.id;
  }
}
