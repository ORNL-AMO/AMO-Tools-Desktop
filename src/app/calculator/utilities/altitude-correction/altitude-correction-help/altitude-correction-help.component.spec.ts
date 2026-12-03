import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AltitudeCorrectionHelpComponent } from './altitude-correction-help.component';
import { AltitudeCorrectionService } from '../altitude-correction.service';

describe('AltitudeCorrectionHelpComponent', () => {
  let component: AltitudeCorrectionHelpComponent;
  let fixture: ComponentFixture<AltitudeCorrectionHelpComponent>;
  let currentField: BehaviorSubject<string>;

  beforeEach(async () => {
    currentField = new BehaviorSubject<string>('default');
    await TestBed.configureTestingModule({
      declarations: [AltitudeCorrectionHelpComponent],
      providers: [{ provide: AltitudeCorrectionService, useValue: { currentField } as Partial<AltitudeCorrectionService> }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(AltitudeCorrectionHelpComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('subscribes to currentField on init', () => {
    expect(component.currentField).toBe('default');
  });

  describe('template visibility', () => {
    it('hides the altitude help for other fields', () => {
      expect(fixture.nativeElement.querySelector('h6')).toBeNull();
    });

    it('shows the altitude help when altitude is focused', () => {
      currentField.next('altitude');
      fixture.detectChanges();
      const h6 = fixture.nativeElement.querySelector('h6');
      expect(h6).not.toBeNull();
      expect(h6.textContent).toContain('Altitude');
    });
  });

  it('stops tracking currentField after destroy', () => {
    fixture.destroy();
    currentField.next('altitude');
    expect(component.currentField).toBe('default');
  });
});
