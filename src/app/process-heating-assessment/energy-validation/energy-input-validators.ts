import { Validators } from '@angular/forms';

/** Applied to every Metered and Designed Energy input while its energy source is turned on. Every input is optional; only negatives are invalid. */
export const ENERGY_INPUT_VALIDATORS = [Validators.min(0)];
