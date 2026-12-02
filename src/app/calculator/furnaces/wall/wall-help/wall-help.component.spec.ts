import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { WallHelpComponent } from './wall-help.component';
import { WallService } from '../wall.service';
import { Settings } from '../../../../shared/models/settings';

const FIELD_HELP: Array<{ field: string, title: string }> = [
  { field: 'operationHours', title: 'Annual Operating Hours' },
  { field: 'fuelCost', title: 'Fuel Cost' },
  { field: 'energySourceType', title: 'Energy Source' },
  { field: 'availableHeat', title: 'Available Heat' },
  { field: 'avgSurfaceTemp', title: 'Average Surface Temperature' },
  { field: 'ambientTemp', title: 'Ambient Temperature' },
  { field: 'windVelocity', title: 'Wind Velocity' },
  { field: 'surfaceShape', title: 'Surface Shape / Orientation' },
  { field: 'surfaceEmissivity', title: 'Emissivity of the Source' },
  { field: 'surfaceArea', title: 'Total Outside Surface Area' },
  { field: 'correctionFactor', title: 'Correction Factor' },
];

const SUGGESTION_TEXT = 'Look for cracks, breaks and erosion of insulation.';

describe('WallHelpComponent', () => {
  let component: WallHelpComponent;
  let fixture: ComponentFixture<WallHelpComponent>;
  let serviceStub: Partial<WallService>;

  function normalize(el: Element): string {
    return el.textContent.replace(/\s+/g, ' ').trim();
  }

  function getFieldTitles(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('div.my-2 > h6'))
      .map((el: Element) => normalize(el))
      .filter(text => FIELD_HELP.some(help => text.startsWith(help.title)));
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
      declarations: [WallHelpComponent],
      providers: [{ provide: WallService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(WallHelpComponent);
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
      expect(fixture.nativeElement.querySelector('.fa-chevron-right')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.fa-chevron-down')).toBeNull();
    });

    it('shows suggestions with an expanded chevron after toggling', () => {
      component.toggleSuggestions();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain(SUGGESTION_TEXT);
      expect(fixture.nativeElement.querySelector('.fa-chevron-down')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.fa-chevron-right')).toBeNull();
    });

    it('hides suggestions again after a second toggle', () => {
      component.toggleSuggestions();
      component.toggleSuggestions();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain(SUGGESTION_TEXT);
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
