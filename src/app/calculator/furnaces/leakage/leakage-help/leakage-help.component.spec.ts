import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { LeakageHelpComponent } from './leakage-help.component';
import { LeakageService } from '../leakage.service';
import { Settings } from '../../../../shared/models/settings';

const FIELD_HELP: Array<{ field: string, title: string }> = [
  { field: 'operationHours', title: 'Annual Operating Hours' },
  { field: 'fuelCost', title: 'Fuel Cost' },
  { field: 'energySourceType', title: 'Energy Source' },
  { field: 'draftPressure', title: 'Furnace Draft Pressure' },
  { field: 'openingArea', title: 'Opening Area' },
  { field: 'leakageGasTemperature', title: 'Temperature of Leaking Gases' },
  { field: 'specificGravity', title: 'Specific Gravity of Flue Gas (Air = 1.0)' },
  { field: 'ambientTemperature', title: 'Ambient Temperature' },
];

const SUGGESTION_TEXT = 'Eliminate or reduce size of the openings.';
const DESCRIPTION_TEXT = 'Air leak losses occur when there is a pressure different between inside the furnace and outside.';

describe('LeakageHelpComponent', () => {
  let component: LeakageHelpComponent;
  let fixture: ComponentFixture<LeakageHelpComponent>;
  let serviceStub: Partial<LeakageService>;

  function normalize(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function getFieldTitles(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('div.my-2 > h6'))
      .map((el: Element) => normalize(el))
      .filter(text => FIELD_HELP.some(help => text.startsWith(help.title)));
  }

  function getChevron(labelIndex: number): HTMLElement {
    return fixture.nativeElement.querySelectorAll('label.p-1')[labelIndex].querySelector('.fa');
  }

  function setCurrentField(field: string): void {
    serviceStub.currentField.next(field);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    serviceStub = {
      currentField: new BehaviorSubject<string>('default'),
    };

    await TestBed.configureTestingModule({
      declarations: [LeakageHelpComponent],
      providers: [{ provide: LeakageService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(LeakageHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('follows the current field from the service', () => {
      expect(component.currentField).toBe('default');
      setCurrentField('fuelCost');
      expect(component.currentField).toBe('fuelCost');
    });

    it('shows no field help for the default field', () => {
      expect(getFieldTitles()).toEqual([]);
    });
  });

  describe('field help', () => {
    FIELD_HELP.forEach(({ field, title }) => {
      it(`shows only the ${field} help when that field is focused`, () => {
        setCurrentField(field);
        expect(getFieldTitles().length).toBe(1);
        expect(getFieldTitles()[0].startsWith(title)).toBeTrue();
      });
    });
  });

  describe('savings suggestions', () => {
    it('hides suggestions by default with a collapsed chevron', () => {
      expect(fixture.nativeElement.textContent).not.toContain(SUGGESTION_TEXT);
      expect(getChevron(1).classList).toContain('fa-chevron-right');
      expect(getChevron(1).classList).not.toContain('fa-chevron-down');
    });

    it('shows suggestions with an expanded chevron after toggling', () => {
      component.toggleSuggestions();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(SUGGESTION_TEXT);
      expect(getChevron(1).classList).toContain('fa-chevron-down');
      expect(getChevron(1).classList).not.toContain('fa-chevron-right');
    });

    it('hides suggestions again after a second toggle', () => {
      component.toggleSuggestions();
      component.toggleSuggestions();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain(SUGGESTION_TEXT);
    });
  });

  describe('description', () => {
    it('shows the description by default with an expanded chevron', () => {
      expect(fixture.nativeElement.textContent).toContain(DESCRIPTION_TEXT);
      expect(getChevron(0).classList).toContain('fa-chevron-down');
      expect(getChevron(0).classList).not.toContain('fa-chevron-right');
    });

    it('hides the description after toggling', () => {
      component.toggleDescription();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain(DESCRIPTION_TEXT);
      expect(getChevron(0).classList).toContain('fa-chevron-right');
      expect(getChevron(0).classList).not.toContain('fa-chevron-down');
    });
  });

  describe('destroy', () => {
    it('stops following the current field after destroy', () => {
      setCurrentField('fuelCost');
      fixture.destroy();
      serviceStub.currentField.next('energySourceType');
      expect(component.currentField).toBe('fuelCost');
    });
  });
});
