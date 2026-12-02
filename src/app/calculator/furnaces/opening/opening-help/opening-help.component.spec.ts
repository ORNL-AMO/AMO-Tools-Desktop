import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { OpeningHelpComponent } from './opening-help.component';
import { OpeningService } from '../opening.service';
import { Settings } from '../../../../shared/models/settings';

// Stands in for ngx-bootstrap's ModalDirective so `#viewFactorModal="bs-modal"` resolves.
@Directive({
  selector: '[bsModal]',
  exportAs: 'bs-modal',
  standalone: false,
})
class BsModalStubDirective {
  show = jasmine.createSpy('show');
  hide = jasmine.createSpy('hide');
}

const FIELD_HELP: Array<{ field: string, title: string }> = [
  { field: 'operationHours', title: 'Annual Operating Hours' },
  { field: 'fuelCost', title: 'Fuel Cost' },
  { field: 'energySourceType', title: 'Energy Source' },
  { field: 'availableHeat', title: 'Available Heat' },
  { field: 'openingType', title: 'Select Type' },
  { field: 'numberOfOpenings', title: 'Number of Openings of Same Size and Shape' },
  { field: 'wallThickness', title: 'Furnace Wall Thickness' },
  { field: 'lengthOfOpening', title: 'Length of Openings Or Diameter of Openings' },
  { field: 'heightOfOpening', title: 'Height of Openings' },
  { field: 'viewFactor', title: 'View Factor' },
  { field: 'insideTemp', title: 'Average Inside Temperature' },
  { field: 'ambientTemp', title: 'Ambient Temperature' },
  { field: 'emissivity', title: 'Emissivity of the Source' },
  { field: 'percentTimeOpen', title: 'Time Open' },
];

const SUGGESTION_TEXT = 'Use and maintain proper seals to eliminate or reduce size of openings.';

describe('OpeningHelpComponent', () => {
  let component: OpeningHelpComponent;
  let fixture: ComponentFixture<OpeningHelpComponent>;
  let serviceStub: Partial<OpeningService>;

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
      modalOpen: new BehaviorSubject<boolean>(false),
    };

    await TestBed.configureTestingModule({
      declarations: [OpeningHelpComponent, BsModalStubDirective],
      providers: [{ provide: OpeningService, useValue: serviceStub }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(OpeningHelpComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('settings', { unitsOfMeasure: 'Imperial' } as Settings);
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('follows the current field from the service', () => {
      expect(component.currentField).toBe('default');
      setCurrentField('viewFactor');
      expect(component.currentField).toBe('viewFactor');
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

  describe('view factor modal', () => {
    it('opens the modal and flags it open', () => {
      component.showViewFactor();
      expect(serviceStub.modalOpen.getValue()).toBeTrue();
      expect((component.viewFactorModal as unknown as BsModalStubDirective).show).toHaveBeenCalled();
    });

    it('closes the modal and flags it closed', () => {
      component.showViewFactor();
      component.hideViewFactorModal();
      expect(serviceStub.modalOpen.getValue()).toBeFalse();
      expect((component.viewFactorModal as unknown as BsModalStubDirective).hide).toHaveBeenCalled();
    });
  });

  describe('destroy', () => {
    it('stops following the current field after destroy', () => {
      setCurrentField('fuelCost');
      fixture.destroy();
      serviceStub.currentField.next('emissivity');
      expect(component.currentField).toBe('fuelCost');
    });
  });
});
