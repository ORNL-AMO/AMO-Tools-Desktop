import { Injectable } from '@angular/core';
import { NgxIndexedDBService } from 'ngx-indexed-db';
import { BehaviorSubject, firstValueFrom, map, Observable } from 'rxjs';
import { WallLossesSurface } from '../shared/models/materials';
import { WallLossesSurfaceStoreMeta } from './dbConfig';

@Injectable()
export class WallLossesSurfaceDbService {

  storeName: string = WallLossesSurfaceStoreMeta.store;
  dbWallLossesSurfaceMaterials: BehaviorSubject<Array<WallLossesSurface>>;

  constructor(private dbService: NgxIndexedDBService
  ) {
    this.dbWallLossesSurfaceMaterials = new BehaviorSubject<Array<WallLossesSurface>>([]);
  }

  insertDefaultMaterials(defaultMaterials: Array<WallLossesSurface>): Observable<number[]> {
    return this.dbService.bulkAdd(this.storeName, defaultMaterials);
  }

  getAllCustomMaterials(): Observable<Array<WallLossesSurface>> {
    return this.dbService.getAll(this.storeName).pipe(
      map((materials: WallLossesSurface[]) => materials.filter((material: WallLossesSurface) => !material.isDefault))
    );
  }

  getAllWithObservable(): Observable<Array<WallLossesSurface>> {
    return this.dbService.getAll(this.storeName);
  }

  getByIdWithObservable(materialId: number): Observable<WallLossesSurface> {
    return this.dbService.getByKey(this.storeName, materialId);
  }

  addWithObservable(material: WallLossesSurface): Observable<WallLossesSurface> {
    return this.dbService.add(this.storeName, material);
  }

  deleteByIdWithObservable(materialId: number): Observable<Array<WallLossesSurface>> {
    return this.dbService.delete(this.storeName, materialId);
  }

  updateWithObservable(material: WallLossesSurface): Observable<WallLossesSurface> {
    return this.dbService.update(this.storeName, material);
  }

  clearWallLossesSurface(): Observable<boolean> {
    //this clears the suite db items as well
    return this.dbService.clear(this.storeName);
  }

  async deleteAllCustomMaterials(): Promise<boolean> {
    const materials: Array<WallLossesSurface> = await firstValueFrom(this.dbService.getAll(this.storeName));
    const customMaterials: Array<WallLossesSurface>  = materials.filter((material: WallLossesSurface) => !material.isDefault);
    for (const material of customMaterials) {
      await firstValueFrom(this.deleteByIdWithObservable(material.id));
    }
    await this.setAllMaterialsFromDb();
    return true;
  }

  /** Refreshes `dbWallLossesSurfaceMaterials` from the database. */
  async setAllMaterialsFromDb(): Promise<void> {
    const allMaterials: Array<WallLossesSurface> = await firstValueFrom(this.getAllWithObservable());
    this.dbWallLossesSurfaceMaterials.next(allMaterials);
  }

  /**
   * Saves a material and refreshes `dbWallLossesSurfaceMaterials`.
   * @returns the new material's id
   */
  async addMaterial(material: WallLossesSurface): Promise<number> {
    const inserted: WallLossesSurface = await firstValueFrom(this.addWithObservable(material));
    await this.setAllMaterialsFromDb();
    return inserted.id;
  }
}
