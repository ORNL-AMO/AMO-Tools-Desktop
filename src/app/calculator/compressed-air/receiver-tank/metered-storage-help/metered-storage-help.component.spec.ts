import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { MeteredStorageHelpComponent } from './metered-storage-help.component';
import { environment } from '../../../../../environments/environment';

const HELP_SECTIONS: Array<{ field: string, heading: string }> = [
  { field: 'lengthOfDemand', heading: 'Length of Demand' },
  { field: 'airFlowRequirement', heading: 'Air Flow Demand' },
  { field: 'meteredControl', heading: 'Metered Flow Control' },
  { field: 'atmosphericPressure', heading: 'Atmospheric Pressure' },
  { field: 'initialTankPressure', heading: 'Initial Tank Pressure' },
  { field: 'finalTankPressure', heading: 'Final Tank Pressure' },
];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('MeteredStorageHelpComponent', () => {
  let component: MeteredStorageHelpComponent;
  let fixture: ComponentFixture<MeteredStorageHelpComponent>;

  // The first .my-2 block is the always-visible intro and the last is the docs link; field sections sit between them.
  function getBlocks(): Array<HTMLElement> {
    return Array.from(fixture.nativeElement.querySelectorAll(':scope > .my-2'));
  }

  function getFieldSections(): Array<HTMLElement> {
    return getBlocks().slice(1, -1);
  }

  function getHeading(section: HTMLElement): string {
    const heading = section.querySelector('h6').cloneNode(true) as HTMLElement;
    heading.querySelectorAll('small').forEach(small => small.remove());
    return normalize(heading.textContent);
  }

  function setCurrentField(currentField: string): void {
    fixture.componentRef.setInput('currentField', currentField);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [MeteredStorageHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(MeteredStorageHelpComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('initialization', () => {
    it('uses the measur docs url for the docs link', () => {
      expect(component.docsLink).toBe(environment.measurDocsUrl);
      const link = fixture.nativeElement.querySelector('a.click-link') as HTMLAnchorElement;
      expect(link.getAttribute('href')).toBe(environment.measurDocsUrl + 'group__receiver__tank__calculator');
    });

    it('always renders the method intro and the docs link', () => {
      const blocks = getBlocks();
      expect(getHeading(blocks[0])).toBe('Metered Storage');
      expect(normalize(blocks[blocks.length - 1].textContent)).toBe('How is Receiver Tank Sizing calculated?');
    });
  });

  describe('template visibility', () => {
    it('renders no field section when currentField is undefined', () => {
      expect(getFieldSections().length).toBe(0);
    });

    it('renders no field section when currentField matches no section', () => {
      setCurrentField('default');
      expect(getFieldSections().length).toBe(0);
    });

    HELP_SECTIONS.forEach(section => {
      it(`renders only the ${section.field} section when it is the current field`, () => {
        setCurrentField(section.field);
        expect(getFieldSections().map(fieldSection => getHeading(fieldSection))).toEqual([section.heading]);
      });
    });
  });
});
