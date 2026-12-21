# Dryer Utility Breakdown Integration

This change stacks on [Desktop PR #9060](https://github.com/ORNL-AMO/AMO-Tools-Desktop/pull/9060)
(`epic-CA-Dryer`) for [issue #4218](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/4218).
It consumes the additive results from [Suite PR #477](https://github.com/ORNL-AMO/MEASUR-Tools-Suite/pull/477).
Both Desktop manifests and npm-generated lockfiles pin `measur-tools-suite@1.2.7-beta.477.1`.
Replace that beta with the approved final version in both packages during release coordination.

## Runtime contract and units

`calculateDryerOperatingCost(input)` remains a stateless call with plain input and
result value objects. No runtime class, vector or cleanup contract changes. The
adapter copies the six new numeric results. Cost components preserve the Suite's
existing total and minimum purge-air rate.

| Result | Suite | Calculator display | Treasure Hunt savings |
| --- | --- | --- | --- |
| `electricityCostPerYear` | $/year, heater + motor + controls | $/year | Electricity cost |
| `coolingWaterCostPerYear` | $/year | $/year | Water cost |
| `purgeAirCostPerYear` | $/year | $/year | Compressed Air cost |
| `electricityConsumptionPerYear` | kWh/year, excludes purge production | kWh/year | kWh/year |
| `coolingWaterConsumptionPerYear` | U.S. gal/year, excludes condensate | gal/year or L/year | kgal/year or m3/year |
| `purgeAirConsumptionPerYear` | Duty-adjusted scf/year | kscf/year or m3/year | kscf/year or m3/year |

The calculator initializes air and water rates from Settings (including Treasure
Hunt) by multiplying per-unit rates by 1,000 in the selected unit system. Existing
input conversion then supplies the Suite's imperial rates. Saved inputs and
explicit examples retain their rates; there is no input migration or new pricing
selector.

The dryer is a `Mixed` opportunity with separate utility summaries. Its parent
retains the existing total monetary savings and has no combined physical
consumption value. Applicable utilities are the union of baseline/modification
dryer types, so a zero utility price does not hide physical consumption. Missing
modifications yield zero savings. Utility cards use each facility utility's own
cost denominator and return zero percent when that denominator is zero.

Implementation costs and additional annual savings remain on the parent for
report totals and on only the first utility child for flattened copy/PPT exports.
This avoids multiplying those values by the number of utilities. Utility cost
savings exclude the additional annual adjustment.

## Report volume boundaries

Treasure Hunt persists Metric water/wastewater usage in liters, while report
summaries, graphs and PPT tables use cubic meters. Report construction normalizes
facility liters to cubic meters without mutating saved usage. Imperial report
water is kgal and air is kscf. Mixed summary/copy air labels now match kscf.
Emission rates use individual gal/L and scf/m3; report volumes are unscaled before
applying those rates. These are report unit corrections, not changes to Suite
cost or purge-pricing formulas. Cost presentation also scales both parent and
utility summaries to the selected dollars/thousands-of-dollars setting, copying
saved cost metadata before conversion so shared references are not scaled twice.

## Suite upgrade prerequisite

The feature branch predates pump/motor API migrations already present on Desktop
`develop`. The beta therefore requires the existing pump adapter migration,
its tests, and the updated power-factor callers in PSAT and motor inventory.
Those files are carried over from Desktop `develop` (including the audited
integration in commit `96fdda4e2`), rather than introducing another runtime API
or retaining deleted constructors. The original application-facing methods and
unit/percentage conventions are retained, with nameplate inputs supplied where
the current Suite power-factor API requires them.

## Deferred work

The specific-power/control-adjustment equation and minimum-rate policy remain
pending [engineering confirmation](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/4218#issuecomment-7925002262).
Purge production remains Compressed Air in Treasure Hunt, including when the
existing electricity-derived minimum sets its price. It is not added to direct
dryer electricity or counted twice. WASM asset names, web/Electron loading,
Suite-backed default data and saved assessment schemas are unchanged.
