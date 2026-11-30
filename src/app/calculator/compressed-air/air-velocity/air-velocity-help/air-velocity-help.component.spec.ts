import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { AirVelocityHelpComponent } from './air-velocity-help.component';
import { Settings } from '../../../../shared/models/settings';

const IMPERIAL_SETTINGS = { unitsOfMeasure: 'Imperial' } as Settings;
const METRIC_SETTINGS = { unitsOfMeasure: 'Metric' } as Settings;

const SECTIONS: Array<{ field: string, heading: string }> = [
  { field: 'airFlow', heading: 'Air Flow' },
  { field: 'pipePressure', heading: 'Pipe Pressure' },
  { field: 'atmosphericPressure', heading: 'Atmospheric Pressure' },
];

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('AirVelocityHelpComponent', () => {
  let fixture: ComponentFixture<AirVelocityHelpComponent>;

  function fieldHeadings(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('.help-info > .my-2 > h6'))
      .map((h6: HTMLElement) => normalize(h6.childNodes[0].textContent))
      .filter(heading => SECTIONS.some(s => s.heading === heading));
  }

  function heuristics(): Array<string> {
    return Array.from(fixture.nativeElement.querySelectorAll('li')).map((li: HTMLElement) => normalize(li.textContent));
  }

  function render(currentField: string, settings: Settings) {
    fixture.componentRef.setInput('currentField', currentField);
    fixture.componentRef.setInput('settings', settings);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AirVelocityHelpComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(AirVelocityHelpComponent);
  });

  describe('field sections', () => {
    it('renders no field section for an unknown field', () => {
      render('default', IMPERIAL_SETTINGS);
      expect(fieldHeadings()).toEqual([]);
    });

    SECTIONS.forEach(s => {
      it(`renders only the ${s.heading} section for ${s.field}`, () => {
        render(s.field, IMPERIAL_SETTINGS);
        expect(fieldHeadings()).toEqual([s.heading]);
      });
    });
  });

  describe('velocity heuristics', () => {
    it('shows imperial velocities for non-metric settings', () => {
      render('airFlow', IMPERIAL_SETTINGS);
      expect(heuristics()).toEqual([
        '20 ft/s in the compressed air room',
        '30 ft/s in the plant header',
        '50 ft/s in the final drop to an end use',
      ]);
    });

    it('shows metric velocities for metric settings', () => {
      render('airFlow', METRIC_SETTINGS);
      expect(heuristics()).toEqual([
        '6 m/s in the compressed air room',
        '9 m/s in the plant header',
        '15 m/s in the final drop to an end use',
      ]);
    });
  });

  describe('docs link', () => {
    it('links to the air velocity calculator docs', () => {
      render('airFlow', IMPERIAL_SETTINGS);
      const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a.click-link');
      expect(link.getAttribute('href')).toContain('group__air__velocity__calculator');
    });
  });
});
