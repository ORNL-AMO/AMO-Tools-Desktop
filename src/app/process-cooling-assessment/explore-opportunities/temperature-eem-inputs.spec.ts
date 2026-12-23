import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { Settings } from '../../shared/models/settings';
import { Modification, ModificationEEMProperty } from '../../shared/models/process-cooling-assessment';
import { ProcessCoolingAssessmentService } from '../services/process-cooling-assessment.service';
import { ProcessCoolingUiService } from '../services/process-cooling-ui.service';
import { ModificationService } from '../services/modification.service';
import { ExploreOpportunitiesFormService } from '../services/explore-opportunities-form.service';
import { SystemInformationFormService } from '../system-information/system-information-form.service';
import { IncreaseChilledTemperatureComponent } from './increase-chilled-temperature/increase-chilled-temperature.component';
import { DecreaseCondenserWaterTempComponent } from './decrease-condenser-water-temp/decrease-condenser-water-temp.component';
import { SlidingCondenserWaterTemperatureComponent } from './sliding-condenser-water-temperature/sliding-condenser-water-temperature.component';
import { UseFreeCoolingComponent } from './use-free-cooling/use-free-cooling.component';

const MOCK_SETTINGS = { unitsOfMeasure: 'Imperial', powerMeasurement: 'kW' } as Settings;
const BASELINE_VALUES = {
  increaseChilledWaterTemp: { chilledWaterSupplyTemp: 44 },
  decreaseCondenserWaterTemp: { condenserWaterTemp: 85 },
  useSlidingCondenserWaterTemp: { followingTempDifferential: 10 },
  useFreeCooling: { usesFreeCooling: true, isHEXRequired: true, HEXApproachTemp: 5 },
};

function makeModification(chilledWaterTemperature = 44, condenserWaterTemperature = 85): Modification {
  return {
    id: 'mod-a',
    increaseChilledWaterTemp: { chilledWaterSupplyTemp: chilledWaterTemperature, useOpportunity: false },
    decreaseCondenserWaterTemp: { condenserWaterTemp: condenserWaterTemperature, useOpportunity: false },
    useSlidingCondenserWaterTemp: { followingTempDifferential: 10, isConstantCondenserWaterTemp: false, useOpportunity: false },
    useFreeCooling: { usesFreeCooling: true, isHEXRequired: true, HEXApproachTemp: 5, useOpportunity: false },
  } as Modification;
}

describe('temperature EEM inputs', () => {
  let selectedModification: Subject<Modification>;

  beforeEach(async () => {
    selectedModification = new Subject<Modification>();
    await TestBed.configureTestingModule({
      imports: [FormsModule, ReactiveFormsModule],
      declarations: [
        IncreaseChilledTemperatureComponent,
        DecreaseCondenserWaterTempComponent,
        SlidingCondenserWaterTemperatureComponent,
        UseFreeCoolingComponent,
      ],
      providers: [
        {
          provide: ProcessCoolingAssessmentService,
          useValue: { settingsSignal: signal(MOCK_SETTINGS) },
        },
        {
          provide: ModificationService,
          useValue: {
            selectedModification$: selectedModification.asObservable(),
            getBaselineExploreOppsValues: () => BASELINE_VALUES,
            updateModificationEEM: jasmine.createSpy('updateModificationEEM'),
          },
        },
        { provide: ProcessCoolingUiService, useValue: { focusedFieldSignal: signal('') } },
        ExploreOpportunitiesFormService,
        SystemInformationFormService,
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  function createChilledTemperatureComponent(): {
    component: IncreaseChilledTemperatureComponent;
    fixture: ComponentFixture<IncreaseChilledTemperatureComponent>;
  } {
    const fixture = TestBed.createComponent(IncreaseChilledTemperatureComponent);
    fixture.detectChanges();
    return { component: fixture.componentInstance, fixture };
  }

  function createCondenserTemperatureComponent(): {
    component: DecreaseCondenserWaterTempComponent;
    fixture: ComponentFixture<DecreaseCondenserWaterTempComponent>;
  } {
    const fixture = TestBed.createComponent(DecreaseCondenserWaterTempComponent);
    fixture.detectChanges();
    return { component: fixture.componentInstance, fixture };
  }

  /**
   * Echoes each autosave back through selectedModification$, like the real store round-trip.
   * @param modification The modification the echoed copies are based on.
   */
  function echoAutosave(modification: Modification): void {
    const updateModificationEEM = TestBed.inject(ModificationService).updateModificationEEM as jasmine.Spy;
    updateModificationEEM.and.callFake((eemName: ModificationEEMProperty, value: unknown) => {
      selectedModification.next({ ...modification, [eemName]: value });
    });
  }

  /**
   * Types into a number input one character at a time through the browser's editing pipeline,
   * so the input sanitizes values (e.g. reports "44" for "44.") the way it does for a real user.
   * @param fixture The fixture containing the input.
   * @param selector CSS selector for the input.
   * @param text The characters to type.
   * @returns The input element.
   */
  function typeInto(fixture: ComponentFixture<unknown>, selector: string, text: string): HTMLInputElement {
    const input: HTMLInputElement = fixture.nativeElement.querySelector(selector);
    input.focus();
    for (const character of text) {
      document.execCommand('insertText', false, character);
      fixture.detectChanges();
    }
    return input;
  }

  it('does not re-patch the chilled-water input when the emitted value matches the form', () => {
    const { component } = createChilledTemperatureComponent();
    component.chilledWaterTemperature.setValue(45.25);
    const patchValue = spyOn(component.form, 'patchValue').and.callThrough();

    selectedModification.next(makeModification(45.25));

    expect(patchValue).not.toHaveBeenCalled();
  });

  it('patches the chilled-water input when the emitted value differs from the form', () => {
    const { component } = createChilledTemperatureComponent();
    component.chilledWaterTemperature.setValue(45.25);
    const patchValue = spyOn(component.form, 'patchValue').and.callThrough();

    selectedModification.next(makeModification(46));

    expect(patchValue).toHaveBeenCalledWith({ chilledWaterTemperature: 46 }, { emitEvent: false });
  });

  it('does not re-patch the condenser-water input when the emitted value matches the form', () => {
    const { component } = createCondenserTemperatureComponent();
    component.condenserWaterTemperature.setValue(84.75);
    const patchValue = spyOn(component.form, 'patchValue').and.callThrough();

    selectedModification.next(makeModification(44, 84.75));

    expect(patchValue).not.toHaveBeenCalled();
  });

  it('patches the condenser-water input when the emitted value differs from the form', () => {
    const { component } = createCondenserTemperatureComponent();
    component.condenserWaterTemperature.setValue(84.75);
    const patchValue = spyOn(component.form, 'patchValue').and.callThrough();

    selectedModification.next(makeModification(44, 84));

    expect(patchValue).toHaveBeenCalledWith({ condenserWaterTemperature: 84 }, { emitEvent: false });
  });

  it('updates the condenser disabled state when the modification re-emits', () => {
    const { component } = createCondenserTemperatureComponent();
    selectedModification.next(makeModification());
    const slidingEnabled = makeModification();
    slidingEnabled.useSlidingCondenserWaterTemp.useOpportunity = true;

    selectedModification.next(slidingEnabled);

    expect(component.isOpportunityDisabled).toBeTrue();
  });

  it('keeps a typed decimal in the chilled-water input through autosave', () => {
    const { fixture } = createChilledTemperatureComponent();
    const modification = makeModification(null);
    modification.increaseChilledWaterTemp.useOpportunity = true;
    echoAutosave(modification);
    selectedModification.next(modification);
    fixture.detectChanges();

    const input = typeInto(fixture, '#modificationChilledWaterTemp', '44.5');

    expect(input.value).toBe('44.5');
  });

  it('keeps a typed decimal in the condenser-water input through autosave', () => {
    const { fixture } = createCondenserTemperatureComponent();
    const modification = makeModification(44, null);
    modification.decreaseCondenserWaterTemp.useOpportunity = true;
    echoAutosave(modification);
    selectedModification.next(modification);
    fixture.detectChanges();

    const input = typeInto(fixture, '#modificationCondenserWaterTemp', '84.5');

    expect(input.value).toBe('84.5');
  });

  it('keeps a typed decimal in the following temperature differential input through autosave', () => {
    const fixture = TestBed.createComponent(SlidingCondenserWaterTemperatureComponent);
    fixture.detectChanges();
    const modification = makeModification();
    modification.useSlidingCondenserWaterTemp = { ...modification.useSlidingCondenserWaterTemp, followingTempDifferential: null, useOpportunity: true };
    echoAutosave(modification);
    selectedModification.next(modification);
    fixture.detectChanges();

    const input = typeInto(fixture, '#modificationFollowingTempDifferential', '10.5');

    expect(input.value).toBe('10.5');
  });

  it('keeps a typed decimal in the HEX approach temperature input through autosave', () => {
    const fixture = TestBed.createComponent(UseFreeCoolingComponent);
    fixture.detectChanges();
    const modification = makeModification();
    modification.useFreeCooling = { ...modification.useFreeCooling, HEXApproachTemp: null, useOpportunity: true };
    echoAutosave(modification);
    selectedModification.next(modification);
    fixture.detectChanges();

    const input = typeInto(fixture, '#modificationHEXApproachTemp', '5.5');

    expect(input.value).toBe('5.5');
  });
});
