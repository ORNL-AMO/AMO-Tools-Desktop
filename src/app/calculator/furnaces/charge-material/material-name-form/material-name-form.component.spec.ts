import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { MaterialNameFormComponent } from './material-name-form.component';
import { ChargeMaterialService } from '../charge-material.service';
import { ChargeMaterial } from '../../../../shared/models/phast/losses/chargeMaterial';
import { Settings } from '../../../../shared/models/settings';

const SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;

function makeMaterial(name: string, chargeMaterialType: string = 'Solid'): ChargeMaterial {
  return { name, chargeMaterialType } as ChargeMaterial;
}

function makeNameForm(material: ChargeMaterial): UntypedFormGroup {
  return new UntypedFormGroup({ name: new UntypedFormControl(material.name, Validators.required) });
}

type ServiceSpy = jasmine.SpyObj<ChargeMaterialService> & {
  baselineData: BehaviorSubject<Array<ChargeMaterial>>;
  modificationData: BehaviorSubject<Array<ChargeMaterial>>;
  collapseMapping: BehaviorSubject<{ [index: number]: boolean }>;
  resetData: BehaviorSubject<boolean>;
  generateExample: BehaviorSubject<boolean>;
  currentField: BehaviorSubject<string>;
};

function makeServiceSpy(): ServiceSpy {
  const spy = jasmine.createSpyObj('ChargeMaterialService',
    ['getMaterialNameForm', 'getMaterialObjectFromForm', 'updateDataArray', 'removeLoss']) as ServiceSpy;
  spy.baselineData = new BehaviorSubject([makeMaterial('Baseline A'), makeMaterial('Baseline B', 'Gas')]);
  spy.modificationData = new BehaviorSubject([makeMaterial('Mod A')]);
  spy.collapseMapping = new BehaviorSubject({});
  spy.resetData = new BehaviorSubject(undefined);
  spy.generateExample = new BehaviorSubject(undefined);
  spy.currentField = new BehaviorSubject('default');
  spy.getMaterialNameForm.and.callFake(makeNameForm);
  return spy;
}

describe('MaterialNameFormComponent', () => {
  let fixture: ComponentFixture<MaterialNameFormComponent>;
  let component: MaterialNameFormComponent;
  let service: ServiceSpy;

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector);
  }

  function createComponent(isBaseline: boolean, index: number = 0, selected: boolean = true): void {
    fixture = TestBed.createComponent(MaterialNameFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', SETTINGS);
    fixture.componentRef.setInput('isBaseline', isBaseline);
    fixture.componentRef.setInput('index', index);
    fixture.componentRef.setInput('selected', selected);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = makeServiceSpy();
    await TestBed.configureTestingModule({
      declarations: [MaterialNameFormComponent],
      imports: [ReactiveFormsModule],
      providers: [{ provide: ChargeMaterialService, useValue: service }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  describe('initialization', () => {
    it('builds the form from the baseline item at its index', () => {
      createComponent(true, 1);
      expect(service.getMaterialNameForm).toHaveBeenCalledWith(service.baselineData.getValue()[1]);
      expect(component.materialType).toBe('Gas');
      expect(component.materialNameForm.controls.name.value).toBe('Baseline B');
    });

    it('builds the form from the modification item when not baseline', () => {
      createComponent(false, 0);
      expect(component.materialNameForm.controls.name.value).toBe('Mod A');
    });

    it('reads the collapse state for its index', () => {
      service.collapseMapping.next({ 1: true });
      createComponent(true, 1);
      expect(component.isMaterialCollapsed).toBeTrue();
    });

    it('rebuilds the form on reset and generate example', () => {
      createComponent(true, 0);
      service.getMaterialNameForm.calls.reset();
      service.resetData.next(true);
      service.generateExample.next(true);
      expect(service.getMaterialNameForm).toHaveBeenCalledTimes(2);
    });
  });

  describe('template visibility: collapse chevrons', () => {
    it('shows the up chevron for an expanded baseline material', () => {
      createComponent(true);
      expect(query('.fa-chevron-up')).not.toBeNull();
      expect(query('.fa-chevron-down')).toBeNull();
    });

    it('shows the down chevron after collapsing', () => {
      createComponent(true);
      component.collapseMaterial();
      fixture.detectChanges();
      expect(query('.fa-chevron-down')).not.toBeNull();
      expect(query('.fa-chevron-up')).toBeNull();
      expect(service.collapseMapping.getValue()).toEqual({ 0: true });
    });

    it('shows no chevrons for a modification material', () => {
      createComponent(false);
      expect(query('.fa-chevron-up')).toBeNull();
      expect(query('.fa-chevron-down')).toBeNull();
    });
  });

  describe('template visibility: name display', () => {
    it('shows the name, edit icon and remove link for a baseline material', () => {
      createComponent(true, 1);
      expect(query('.fa-pencil')).not.toBeNull();
      expect(query('label').textContent).toContain('Baseline B');
      expect(query('a.add-loss').textContent.trim()).toBe('+Remove Loss');
      expect(query('#equipmentName')).toBeNull();
    });

    it('hides the remove link for a modification material', () => {
      createComponent(false);
      expect(query('label').textContent).toContain('Mod A');
      expect(query('a.add-loss')).toBeNull();
    });
  });

  describe('template visibility: editing name', () => {
    beforeEach(() => {
      createComponent(true);
      component.editName();
      fixture.detectChanges();
    });

    it('swaps the display for the name input', () => {
      expect(query('#equipmentName')).not.toBeNull();
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-pencil')).toBeNull();
      expect(query('a.add-loss')).toBeNull();
    });

    it('shows no error while the name is valid', () => {
      expect(query('.alert-danger')).toBeNull();
    });

    it('shows no error for an invalid but pristine name', () => {
      component.materialNameForm.controls.name.setValue('');
      fixture.detectChanges();
      expect(query('.alert-danger')).toBeNull();
    });

    it('shows the required error for a dirty empty name', () => {
      component.materialNameForm.controls.name.setValue('');
      component.materialNameForm.controls.name.markAsDirty();
      fixture.detectChanges();
      expect(query('.alert-danger').textContent.trim()).toBe('Please enter a loss name.');
    });

    it('returns to display mode and saves the name when done', () => {
      const built = makeMaterial('Renamed');
      service.getMaterialObjectFromForm.and.returnValue(built);
      component.doneEditingName();
      fixture.detectChanges();
      expect(service.getMaterialObjectFromForm).toHaveBeenCalledWith(component.materialNameForm, 'Solid');
      expect(service.updateDataArray).toHaveBeenCalledWith(built, 0, true);
      expect(query('#equipmentName')).toBeNull();
      expect(query('.fa-pencil')).not.toBeNull();
    });
  });

  describe('user actions', () => {
    it('removes the loss at its index', () => {
      createComponent(true, 1);
      component.removeLoss();
      expect(service.removeLoss).toHaveBeenCalledWith(1);
    });

    it('disables and re-enables the form when selection changes', () => {
      createComponent(true, 0, true);
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.materialNameForm.disabled).toBeTrue();
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.materialNameForm.enabled).toBeTrue();
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form after destroy', () => {
      createComponent(true);
      service.getMaterialNameForm.calls.reset();
      fixture.destroy();
      service.resetData.next(true);
      service.generateExample.next(true);
      expect(service.getMaterialNameForm).not.toHaveBeenCalled();
    });
  });
});
