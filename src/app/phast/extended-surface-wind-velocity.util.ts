import { ConvertValue } from '../shared/convert-units/ConvertValue';
import { Settings } from '../shared/models/settings';

/** Wind velocity, in mph, that extended surface losses assume in both unit systems. */
const EXTENDED_SURFACE_WIND_VELOCITY_MPH = 5;

/**
 * Extended surface losses are calculated as wall losses, which read wind velocity in km/h for Metric
 * assessments. The assumed wind is expressed in the assessment's unit system so it lands on 5 mph
 * after the wall-loss conversion.
 * @param settings the assessment's settings
 * @returns the assumed wind velocity, in mph for Imperial or km/h for Metric
 */
export function getExtendedSurfaceWindVelocity(settings: Settings): number {
  if (settings.unitsOfMeasure === 'Metric') {
    return new ConvertValue(EXTENDED_SURFACE_WIND_VELOCITY_MPH, 'mph', 'km/h').convertedValue;
  }
  return EXTENDED_SURFACE_WIND_VELOCITY_MPH;
}
