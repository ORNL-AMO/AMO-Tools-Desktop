import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule, UntypedFormBuilder } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { LossNameFormComponent } from './loss-name-form.component';
import { CoolingService } from '../cooling.service';
import { CoolingFormService } from '../cooling-form.service';
import { Settings } from '../../../../shared/models/settings';
import { CoolingLoss } from '../../../../shared/models/phast/losses/coolingLoss';

function makeLiquidLoss(name: string): CoolingLoss {
  return {
    name,
    coolingMedium: 'Liquid',
    liquidCoolingLoss: {
      flowRate: 100, density: 8.338, initialTemperature: 70, outletTemperature: 90,
      finalTemperature: 0, specificHeat: 1, correctionFactor: 1,
    },
  };
}

function makeCoolingService(baselineData: Array<CoolingLoss>, modificationData?: Array<CoolingLoss>) {
  return jasmine.createSpyObj('CoolingService', ['updateDataArray', 'removeLoss'], {
    baselineData: new BehaviorSubject<Array<CoolingLoss>>(baselineData),
    modificationData: new BehaviorSubject<Array<CoolingLoss>>(modificationData),
    resetData: new BehaviorSubject<boolean>(undefined),
    generateExample: new BehaviorSubject<boolean>(undefined),
    currentField: new BehaviorSubject<string>('default'),
  });
}

describe('LossNameFormComponent', () => {
  let component: LossNameFormComponent;
  let fixture: ComponentFixture<LossNameFormComponent>;
  let coolingService: any;

  function query(selector: string): HTMLElement {
    return fixture.nativeElement.querySelector(selector);
  }

  function displayedName(): string {
    const pencil = query('.fa-pencil');
    return pencil ? (pencil.nextElementSibling as HTMLElement).textContent.trim() : null;
  }

  function removeLink(): HTMLElement {
    return query('a.add-loss');
  }

  async function setup(isBaseline: boolean = true, index: number = 0,
    baselineData: Array<CoolingLoss> = [makeLiquidLoss('Loss #1'), makeLiquidLoss('Loss #2')],
    modificationData?: Array<CoolingLoss>) {
    coolingService = makeCoolingService(baselineData, modificationData);
    await TestBed.configureTestingModule({
      declarations: [LossNameFormComponent],
      imports: [ReactiveFormsModule],
      providers: [
        CoolingFormService,
        UntypedFormBuilder,
        { provide: CoolingService, useValue: coolingService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(LossNameFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.componentRef.setInput('isBaseline', isBaseline);
    fixture.componentRef.setInput('index', index);
    fixture.componentRef.setInput('selected', true);
    fixture.detectChanges();
  }

  describe('initialization', () => {
    it('builds the name form from the baseline loss at its index', async () => {
      await setup(true, 1);
      expect(component.lossNameForm.controls.name.value).toBe('Loss #2');
      expect(displayedName()).toBe('Loss #2');
    });

    it('builds the name form from the modification loss', async () => {
      await setup(false, 0, [makeLiquidLoss('Loss #1')], [makeLiquidLoss('Modified Loss')]);
      expect(displayedName()).toBe('Modified Loss');
    });

    it('rebuilds the form on reset and example generation', async () => {
      await setup();
      coolingService.baselineData.next([makeLiquidLoss('Reset Loss')]);
      coolingService.resetData.next(true);
      expect(component.lossNameForm.controls.name.value).toBe('Reset Loss');
      coolingService.baselineData.next([makeLiquidLoss('Example Loss')]);
      coolingService.generateExample.next(true);
      expect(component.lossNameForm.controls.name.value).toBe('Example Loss');
    });
  });

  describe('template visibility: name editing', () => {
    it('shows the name and hides the input when not editing', async () => {
      await setup();
      expect(displayedName()).toBe('Loss #1');
      expect(query('#equipmentName')).toBeNull();
      expect(query('.fa-save')).toBeNull();
    });

    it('shows the input and hides the name while editing', async () => {
      await setup();
      component.editName();
      fixture.detectChanges();
      expect(query('#equipmentName')).not.toBeNull();
      expect(query('.fa-save')).not.toBeNull();
      expect(query('.fa-pencil')).toBeNull();
    });

    it('shows the remove link only on the baseline', async () => {
      await setup(true);
      expect(removeLink()).not.toBeNull();
      expect(removeLink().textContent.trim()).toBe('+Remove Loss');
    });

    it('hides the remove link on the modification', async () => {
      await setup(false, 0, [makeLiquidLoss('Loss #1')], [makeLiquidLoss('Loss #1')]);
      expect(removeLink()).toBeNull();
    });
  });

  describe('template visibility: validation', () => {
    it('hides the error for a valid name', async () => {
      await setup();
      component.editName();
      fixture.detectChanges();
      expect(query('.alert-danger')).toBeNull();
    });

    it('hides the error for an empty but pristine name', async () => {
      await setup();
      component.editName();
      component.lossNameForm.controls.name.setValue('');
      fixture.detectChanges();
      expect(query('.alert-danger')).toBeNull();
    });

    it('shows the required error for an empty edited name', async () => {
      await setup();
      component.editName();
      component.lossNameForm.controls.name.setValue('');
      component.lossNameForm.controls.name.markAsDirty();
      fixture.detectChanges();
      expect(query('.alert-danger').textContent.trim()).toBe('Please enter a loss name.');
    });

    it('hides the error when not editing', async () => {
      await setup();
      component.lossNameForm.controls.name.setValue('');
      component.lossNameForm.controls.name.markAsDirty();
      fixture.detectChanges();
      expect(query('.alert-danger')).toBeNull();
    });
  });

  describe('user actions', () => {
    it('saves the edited name to the data array', async () => {
      await setup(true, 1);
      component.editName();
      component.lossNameForm.controls.name.setValue('Renamed');
      component.doneEditingName();
      fixture.detectChanges();
      expect(component.isEditingName).toBeFalse();
      expect(coolingService.updateDataArray).toHaveBeenCalledWith(jasmine.objectContaining({ name: 'Renamed', coolingMedium: 'Liquid' }), 1, true);
      expect(displayedName()).toBe('Renamed');
    });

    it('removes the loss at its index', async () => {
      await setup(true, 1);
      component.removeLoss();
      expect(coolingService.removeLoss).toHaveBeenCalledWith(1);
    });

    it('publishes the focused field', async () => {
      await setup();
      component.focusField('name');
      expect(coolingService.currentField.getValue()).toBe('name');
    });
  });

  describe('form state', () => {
    it('disables and re-enables the form when selection changes', async () => {
      await setup();
      fixture.componentRef.setInput('selected', false);
      fixture.detectChanges();
      expect(component.lossNameForm.disabled).toBeTrue();
      fixture.componentRef.setInput('selected', true);
      fixture.detectChanges();
      expect(component.lossNameForm.enabled).toBeTrue();
    });
  });

  describe('destroy', () => {
    it('stops rebuilding the form after destroy', async () => {
      await setup();
      const form = component.lossNameForm;
      fixture.destroy();
      coolingService.resetData.next(true);
      coolingService.generateExample.next(true);
      expect(component.lossNameForm).toBe(form);
    });
  });
});
