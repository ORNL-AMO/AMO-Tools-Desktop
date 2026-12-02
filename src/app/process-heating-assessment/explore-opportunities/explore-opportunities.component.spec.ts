import { Component, NO_ERRORS_SCHEMA, signal, Type, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ModalDialogService } from '../../shared/modal-dialog.service';
import { Losses } from '../models/phast';
import { ProcessHeatingModification } from '../models/modification';
import { HeatingEquipmentConfiguration } from '../models/views';
import { ModificationService } from '../services/modification.service';
import { ProcessHeatingAssessmentService } from '../services/process-heating-assessment.service';
import { ProcessHeatingUiService } from '../services/process-heating-ui.service';
import { ExploreOpportunitiesComponent } from './explore-opportunities.component';
import { OPPORTUNITY_REGISTRY } from './opportunity-registry';
import { ChargeMaterialOpportunityComponent } from './charge-material-opportunity/charge-material-opportunity.component';
import { WallLossOpportunityComponent } from './wall-loss-opportunity/wall-loss-opportunity.component';
import { AtmosphereOpportunityComponent } from './atmosphere-opportunity/atmosphere-opportunity.component';
import { FixtureMaterialsHandlingOpportunityComponent } from './fixture-materials-handling-opportunity/fixture-materials-handling-opportunity.component';
import { FixtureCoolingOpportunityComponent } from './fixture-cooling-opportunity/fixture-cooling-opportunity.component';
import { CoolingOpportunityComponent } from './cooling-opportunity/cooling-opportunity.component';
import { OpeningSizeOpportunityComponent } from './opening-size-opportunity/opening-size-opportunity.component';
import { OpeningEmissivityOpportunityComponent } from './opening-emissivity-opportunity/opening-emissivity-opportunity.component';
import { OpeningTimeOpenOpportunityComponent } from './opening-time-open-opportunity/opening-time-open-opportunity.component';
import { GasLeakageOpportunityComponent } from './gas-leakage-opportunity/gas-leakage-opportunity.component';
import { AirFuelRatioOpportunityComponent } from './air-fuel-ratio-opportunity/air-fuel-ratio-opportunity.component';
import { PreheatCombustionAirOpportunityComponent } from './preheat-combustion-air-opportunity/preheat-combustion-air-opportunity.component';
import { OperationsOpportunityComponent } from './operations-opportunity/operations-opportunity.component';
import { SlagOpportunityComponent } from './slag-opportunity/slag-opportunity.component';
import { HeatSystemEfficiencyOpportunityComponent } from './heat-system-efficiency-opportunity/heat-system-efficiency-opportunity.component';

const COMPONENTS_BY_LOSS_KEY: Partial<Record<keyof Losses, Type<unknown>[]>> = {
  chargeMaterials: [ChargeMaterialOpportunityComponent],
  wallLosses: [WallLossOpportunityComponent],
  atmosphereLosses: [AtmosphereOpportunityComponent],
  fixtureLosses: [FixtureMaterialsHandlingOpportunityComponent, FixtureCoolingOpportunityComponent],
  coolingLosses: [CoolingOpportunityComponent],
  openingLosses: [OpeningSizeOpportunityComponent, OpeningEmissivityOpportunityComponent, OpeningTimeOpenOpportunityComponent],
  leakageLosses: [GasLeakageOpportunityComponent],
  flueGasLosses: [AirFuelRatioOpportunityComponent, PreheatCombustionAirOpportunityComponent],
  slagLosses: [SlagOpportunityComponent],
};

const ALLOWED_CONFIGURATIONS_BY_GATED_COMPONENT = new Map<Type<unknown>, HeatingEquipmentConfiguration[]>([
  ...COMPONENTS_BY_LOSS_KEY.flueGasLosses!
    .map((component): [Type<unknown>, HeatingEquipmentConfiguration[]] => [component, [HeatingEquipmentConfiguration.FUEL_FIRED]]),
  [SlagOpportunityComponent, [HeatingEquipmentConfiguration.ELECTROTECHNOLOGY_EAF]],
  [HeatSystemEfficiencyOpportunityComponent, [HeatingEquipmentConfiguration.STEAM, HeatingEquipmentConfiguration.CUSTOM_ELECTROTECHNOLOGY]],
]);

const NON_LOSS_COMPONENTS = [OperationsOpportunityComponent, HeatSystemEfficiencyOpportunityComponent];

const ALL_COMPONENTS_IN_ORDER = [...Object.values(COMPONENTS_BY_LOSS_KEY).flat(), ...NON_LOSS_COMPONENTS];

function componentsAllowedFor(components: Type<unknown>[], configuration: HeatingEquipmentConfiguration): Type<unknown>[] {
  return components.filter(component => ALLOWED_CONFIGURATIONS_BY_GATED_COMPONENT.get(component)?.includes(configuration) ?? true);
}

@Component({ selector: 'app-first-stub-opportunity', template: '', standalone: false })
class FirstStubOpportunityComponent {}

@Component({ selector: 'app-second-stub-opportunity', template: '', standalone: false })
class SecondStubOpportunityComponent {}

describe('ExploreOpportunitiesComponent opportunity registry', () => {
  let configuration: WritableSignal<HeatingEquipmentConfiguration>;
  let populatedLossKeys: Set<keyof Losses>;
  let uiService: jasmine.SpyObj<ProcessHeatingUiService>;

  function createComponent(): ExploreOpportunitiesComponent {
    return TestBed.createComponent(ExploreOpportunitiesComponent).componentInstance;
  }

  beforeEach(() => {
    uiService = jasmine.createSpyObj<ProcessHeatingUiService>('ProcessHeatingUiService', ['setExploreNotesKey']);
    populatedLossKeys = new Set(Object.keys(COMPONENTS_BY_LOSS_KEY) as (keyof Losses)[]);
    configuration = signal<HeatingEquipmentConfiguration>(HeatingEquipmentConfiguration.FUEL_FIRED);
    TestBed.configureTestingModule({
      declarations: [ExploreOpportunitiesComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: ModalDialogService, useValue: {} },
        { provide: ProcessHeatingUiService, useValue: uiService },
        { provide: ModificationService, useValue: { selectedModification: signal(undefined), modifications: signal([]), isExploreOpportunitySelected: () => false } },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: {
            scenarioConfiguration: () => configuration(),
            lossSignal: (_scenario: string, lossKey: keyof Losses) => populatedLossKeys.has(lossKey) ? [{}] : [],
          },
        },
      ],
    });
  });

  it('registers every opportunity component in the original template order', () => {
    expect(OPPORTUNITY_REGISTRY.flatMap(entry => entry.opportunityComponents.map(({ component }) => component)))
      .toEqual(ALL_COMPONENTS_IN_ORDER);
  });

  it('shows every fuel-fired opportunity in order for fuel-fired with all baseline losses', () => {
    expect(createComponent().visibleOpportunityComponents())
      .toEqual(componentsAllowedFor(ALL_COMPONENTS_IN_ORDER, HeatingEquipmentConfiguration.FUEL_FIRED));
  });

  it("filters opportunities by the selected modification's configuration", () => {
    const scenarioConfiguration = jasmine.createSpy('scenarioConfiguration').and.returnValue(HeatingEquipmentConfiguration.STEAM);
    TestBed.overrideProvider(ModificationService, { useValue: { selectedModification: signal({ id: 'mod' }), modifications: signal([]), isExploreOpportunitySelected: () => false } });
    TestBed.overrideProvider(ProcessHeatingAssessmentService, { useValue: { scenarioConfiguration, lossSignal: () => [{}] } });

    expect(createComponent().visibleOpportunityComponents())
      .toEqual(componentsAllowedFor(ALL_COMPONENTS_IN_ORDER, HeatingEquipmentConfiguration.STEAM));
    expect(scenarioConfiguration).toHaveBeenCalledWith('mod');
  });

  it('shows only the operations opportunity when baseline has no losses', () => {
    populatedLossKeys.clear();

    expect(createComponent().visibleOpportunityComponents()).toEqual([OperationsOpportunityComponent]);
  });

  for (const heatingEquipmentConfiguration of Object.values(HeatingEquipmentConfiguration)) {
    it(`shows only non-loss opportunities allowed for ${heatingEquipmentConfiguration} when baseline has no losses`, () => {
      populatedLossKeys.clear();
      configuration.set(heatingEquipmentConfiguration);

      expect(createComponent().visibleOpportunityComponents())
        .toEqual(componentsAllowedFor(NON_LOSS_COMPONENTS, heatingEquipmentConfiguration));
    });
  }

  for (const [lossKey, components] of Object.entries(COMPONENTS_BY_LOSS_KEY) as [keyof Losses, Type<unknown>[]][]) {
    it(`shows only ${lossKey} and operations opportunities when only that loss type has baseline data`, () => {
      populatedLossKeys = new Set([lossKey]);
      configuration.set(ALLOWED_CONFIGURATIONS_BY_GATED_COMPONENT.get(components[0])?.[0] ?? HeatingEquipmentConfiguration.FUEL_FIRED);

      expect(createComponent().visibleOpportunityComponents()).toEqual([...components, OperationsOpportunityComponent]);
    });
  }

  for (const heatingEquipmentConfiguration of Object.values(HeatingEquipmentConfiguration)) {
    it(`shows only the opportunities allowed for ${heatingEquipmentConfiguration} even with baseline data for every loss`, () => {
      configuration.set(heatingEquipmentConfiguration);
      const visible = createComponent().visibleOpportunityComponents();

      expect(visible).toEqual(componentsAllowedFor(ALL_COMPONENTS_IN_ORDER, heatingEquipmentConfiguration));
    });
  }

  for (const otherConfiguration of Object.values(HeatingEquipmentConfiguration)) {
    it(`shows the operations opportunity for ${otherConfiguration}`, () => {
      configuration.set(otherConfiguration);

      expect(createComponent().visibleOpportunityComponents()).toContain(OperationsOpportunityComponent);
    });
  }

  it('sets the notes key when focus moves into an opportunity group', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      declarations: [ExploreOpportunitiesComponent, FirstStubOpportunityComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: ModalDialogService, useValue: {} },
        { provide: ProcessHeatingUiService, useValue: uiService },
        { provide: ModificationService, useValue: { selectedModification: signal({ id: 'mod' }), modifications: signal([]), isExploreOpportunitySelected: () => false } },
        { provide: ProcessHeatingAssessmentService, useValue: { scenarioConfiguration: () => configuration(), lossSignal: () => [{}] } },
      ],
    });
    const fixture = TestBed.createComponent(ExploreOpportunitiesComponent);
    spyOn(fixture.componentInstance, 'visibleOpportunityGroups').and.returnValue([{ notesKey: 'wallNotes', components: [FirstStubOpportunityComponent] }]);
    fixture.detectChanges();

    fixture.debugElement.query(By.css('app-first-stub-opportunity')).nativeElement.parentElement.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

    expect(uiService.setExploreNotesKey).toHaveBeenCalledWith('wallNotes');
  });

  it('renders visible opportunities through NgComponentOutlet in order', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      declarations: [ExploreOpportunitiesComponent, FirstStubOpportunityComponent, SecondStubOpportunityComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: ModalDialogService, useValue: {} },
        { provide: ProcessHeatingUiService, useValue: uiService },
        { provide: ModificationService, useValue: { selectedModification: signal({ id: 'mod' }), modifications: signal([]), isExploreOpportunitySelected: () => false } },
        {
          provide: ProcessHeatingAssessmentService,
          useValue: { scenarioConfiguration: () => configuration(), lossSignal: () => [{}] },
        },
      ],
    });
    const fixture = TestBed.createComponent(ExploreOpportunitiesComponent);
    spyOn(fixture.componentInstance, 'visibleOpportunityGroups').and.returnValue([
      { notesKey: 'wallNotes', components: [SecondStubOpportunityComponent] },
      { notesKey: 'chargeNotes', components: [FirstStubOpportunityComponent] },
    ]);
    fixture.detectChanges();

    const rendered = fixture.debugElement.queryAll(By.css('app-first-stub-opportunity, app-second-stub-opportunity'));
    expect(rendered.map(element => element.nativeElement.tagName.toLowerCase()))
      .toEqual(['app-second-stub-opportunity', 'app-first-stub-opportunity']);
  });
});

describe('ExploreOpportunitiesComponent modification header and implementation costs', () => {
  let assessmentService: { scenarioConfiguration: () => HeatingEquipmentConfiguration; lossSignal: () => unknown[]; updateModificationProperty: jasmine.Spy };
  let focusedFieldSignal: WritableSignal<string>;

  function render(selectedModification: ProcessHeatingModification | undefined) {
    TestBed.configureTestingModule({
      declarations: [ExploreOpportunitiesComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: ModalDialogService, useValue: {} },
        { provide: ProcessHeatingUiService, useValue: { focusedFieldSignal, setExploreNotesKey: () => {} } },
        { provide: ModificationService, useValue: { selectedModification: signal(selectedModification), modifications: signal([]), isExploreOpportunitySelected: () => false } },
        { provide: ProcessHeatingAssessmentService, useValue: assessmentService },
      ],
    });
    const fixture = TestBed.createComponent(ExploreOpportunitiesComponent);
    fixture.detectChanges();
    return fixture;
  }

  function costInput(fixture: ComponentFixture<ExploreOpportunitiesComponent>): HTMLInputElement {
    return fixture.debugElement.query(By.css('#implementationCost')).nativeElement;
  }

  beforeEach(() => {
    focusedFieldSignal = signal('default');
    assessmentService = {
      scenarioConfiguration: () => HeatingEquipmentConfiguration.FUEL_FIRED,
      lossSignal: () => [],
      updateModificationProperty: jasmine.createSpy('updateModificationProperty'),
    };
  });

  it('shows the energy efficiency measures header when a modification is selected', () => {
    const fixture = render({ id: 'mod' } as ProcessHeatingModification);

    expect(fixture.nativeElement.querySelector('.eem-title').textContent).toContain('Select Potential Energy Efficiency Measures');
  });

  it('hides the header and implementation costs without a selected modification', () => {
    const fixture = render(undefined);

    expect(fixture.nativeElement.querySelector('.eem-title')).toBeNull();
    expect(fixture.debugElement.query(By.css('#implementationCost'))).toBeNull();
  });

  it('shows the saved implementation cost', () => {
    const fixture = render({ id: 'mod', scenarioOverrides: { implementationCost: 2500 } } as ProcessHeatingModification);

    expect(costInput(fixture).value).toBe('2500');
  });

  it('saves an entered implementation cost to the modification', () => {
    const input = costInput(render({ id: 'mod' } as ProcessHeatingModification));
    input.value = '1200';
    input.dispatchEvent(new Event('change'));

    expect(assessmentService.updateModificationProperty).toHaveBeenCalledWith('mod', 'implementationCost', 1200);
  });

  it('clears the implementation cost when the field is emptied', () => {
    const input = costInput(render({ id: 'mod', scenarioOverrides: { implementationCost: 2500 } } as ProcessHeatingModification));
    input.value = '';
    input.dispatchEvent(new Event('change'));

    expect(assessmentService.updateModificationProperty).toHaveBeenCalledWith('mod', 'implementationCost', undefined);
  });

  it('sets the focused field for help when implementation costs gains focus', () => {
    costInput(render({ id: 'mod' } as ProcessHeatingModification)).dispatchEvent(new FocusEvent('focus'));

    expect(focusedFieldSignal()).toBe('implementationCost');
  });
});

