# Process Heating Development Decisions

Product and data-handling decisions made while building the Process Heating assessment, where the code alone doesn't explain why one option was chosen over another.

## Charge materials with unrelated ids are re-keyed by position

**Issue:** [#9097](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/9097)

**Decision:** When an assessment loads, a modification's charge materials are re-keyed to the baseline ids by list position if none of their ids match baseline and both lists have the same length.

**Why:** Older assessments stored charge materials without ids. Before ids were backfilled on load, the baseline and each modification assigned their own random ids, so a material edited on both sides was saved under unrelated ids and Explore Opportunities could no longer pair it with its baseline material. Position is a reliable match because, until loss entries were kept paired ([#9148](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/9148)), charge materials could not be added or removed once a modification existed, so both lists hold the same materials in the same order.

**Where it applies:** Charge materials only, and before loss entries are paired on load. Other loss types could be added or removed in a modification, so unrelated ids there were a real difference and are paired as separate entries.

## Loss entries stay paired across scenarios

**Issue:** [#9148](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/9148)

**Decision:** Every loss type has the same entries, by id, in the baseline and every modification. Adding an entry in any scenario adds an identical copy to every other scenario. Removing an entry in any scenario removes it everywhere, after a confirmation when modifications exist. Assessments saved with unequal lists get a copy of each missing entry when they open.

**Why:** Comparisons between baseline and modification (Explore Opportunities, the report's Input Summary and Modifications badges) need a counterpart for every entry. An entry added in the app is copied identically, so it never shows as savings or added load by itself. To show a loss eliminated in one scenario, zero its values there instead of removing it.

Opening an older assessment can change its results once. A modification that had an entry removed to show it eliminated gets the entry back, so those savings disappear, and an entry only a modification had is copied into the baseline. This was accepted over zero-valued copies, which need a per-loss-type definition of zero.

**Where it applies:** All heat balance losses, including charge materials, whose add/remove lock is lifted, and auxiliary equipment ([#8900](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8900)). Auxiliary equipment pairs on add and remove only; older assessments with unequal equipment lists are not paired on open, since that would undo equipment a modification removed to show savings. Flue Gas, Energy Input and Energy Input Exhaust Gas calculate from the first entry only, so their entries pair by position: a scenario's existing entry takes the other scenario's id and keeps its own values, instead of gaining a second entry. On open, missing entries are appended and existing entries keep their order. A Flue Gas entry is copied to every modification when the baseline creates it, on its first edit; later baseline edits stay in the baseline.

## Custom Electrotechnology electricity is the full gross heat input

**Issue:** [#9097](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/9097)

**Decision:** For a Custom Electrotechnology furnace, electricity used is the gross heat input, which includes system losses.

**Why:** Custom Electrotechnology has no energy input entry, so the heat balance never produces an "electrical heat delivered" value for it. Every report that priced or totaled electricity from that value showed a blank or invalid result. All of this furnace's energy is electricity, so the electricity bought is the net heat the furnace needs plus the losses set by the system efficiency. For example, at 90% efficiency:

```
net heat required   = 363.15 kWh/hr
system losses       =  40.35 kWh/hr
gross heat input    = 403.45 kWh/hr  (electricity used)
```

Using the net heat instead would under-count cost by the system losses and disagree with the "Annual Energy Used" row, which already uses gross heat input.

**Where it applies:** Executive Summary electricity cost and savings, the Energy Summary electricity row, CO2 emissions, Treasure Hunt electricity, and report rollups, in both the legacy and rebuilt assessments. Other electrotechnology furnaces keep using the electrical heat delivered from their energy input entry. The "Electrical Heat Delivered" result row itself is unchanged.

## Legacy Metric auxiliary equipment power is read as kW

**Issue:** [#8900](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8900), [#9080](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/9080)

**Decision:** When legacy auxiliary equipment is converted, a Metric assessment's "Total Connected Power" for rated equipment is read as kW. A switch between Imperial and Metric converts each item's rated motor power to hp (Imperial) or kW (Metric).

**Why:** Legacy labels the field kW in Metric but always calculates it as hp, so users typed kW and got results about 34% low. The value is read as what the label told users to enter. For example, 75 entered in Metric:

```
legacy:  75 hp = 55.9 kW
rebuild: 75 kW
```

**Where it applies:** The rebuilt module only. Legacy still calculates the field as hp. Rebuilt assessments already converted with the hp reading keep it.

## Metered fuel flow rate follows the fuel type

**Issue:** [#8900](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8900), [#9085](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/9085)

**Decision:** The Metered Energy "Flow Rate During Collection" unit matches the heating value unit: scf/hr or Nm³/hr for gas, lb/hr or kg/hr for solid and liquid fuels. A switch between Imperial and Metric converts the flow rate and heating value by fuel type.

**Why:** Legacy always labels the flow rate as a gas volume and converts both fields as if every fuel were a gas measured per pound. After a unit switch, flow rate × heating value no longer matched the saved fuel energy. For example, 500 lb/hr of coal at 12,000 Btu/lb for 2 hours switched to Metric:

```
before: 14.16 m³/hr x 27,912 kJ/kg x 2 hr = 0.79 GJ
after:  226.80 kg/hr x 27,912 kJ/kg x 2 hr = 12.66 GJ
```

**Where it applies:** The rebuilt module only. Legacy keeps its label and conversion.

## New Flue Gas entries start with 0% moisture in combustion air

**Issue:** [#8900](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8900)

**Decision:** A new Flue Gas entry starts "Moisture in Combustion Air" at 0%, as legacy PHAST does. Pending PO confirmation.

**Why:** The rebuild started new entries at 0.0077%, the standalone calculators' default. That value looks like a lb/lb humidity ratio (0.77%) entered as a percent, so it is 100 times too small for what it seems to mean. Until the PO confirms whether 0.77% was intended, the rebuild matches legacy.

**Where it applies:** New Flue Gas entries in the rebuilt module, by volume and by mass. Saved entries keep their value. The Flue Gas and Air Heating calculators keep 0.0077%.

## Explore Opportunities selects an opportunity when the modification changes its fields

**Issue:** [#8900](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8900), [#8984](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8984)

**Decision:** An opportunity counts as selected when the user turned it on, or when the modification changes any field the opportunity covers, for example after an edit in Expert View. Explore Opportunities, the Executive Summary's "Selected Energy Projects" and the JUSTIFI export all use this rule. Editing a value inside an opportunity selected this way saves its flag.

**Why:** Legacy turns an opportunity's checkbox on whenever the modification differs from the baseline in that opportunity's fields, and the PO asked to keep that. Legacy recomputes the checkbox each time the screen loads and clears one the user ticked without changing anything. The rebuild keeps a ticked box ticked. Saving the flag on edit stops the checkbox from turning itself off while the user types a value back to the baseline's.

**Where it applies:** All 15 opportunities. The fields each one compares are the fields its form resets when unticked.

## Adjust Operational Data shows each energy source's prices

**Issue:** [#8900](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8900), [#8984](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8984)

**Decision:** "Adjust Operational Data" shows only the prices the modification's energy source uses. Operating hours and electricity always show. Fuel shows for everything except steam, and steam only for steam. An Electric Arc Furnace also shows coal carbon, electrode and other fuel prices. When the baseline uses a different energy source, a price it doesn't use shows a dash as its baseline value.

**Why:** PO answer on #8900. Each scenario follows its own energy source, so a modification switched to steam can edit its steam price even though the baseline has none.

**Where it applies:** Explore Opportunities. Expert View's Operations tab keeps its own per-configuration fields.

## No switching to or from Electric Arc Furnace once modifications exist

**Issue:** [#8900](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8900)

**Decision:** Once an assessment has a modification, no scenario switches to or from Electric Arc Furnace (EAF). Fuel Switching leaves EAF out of the furnace types, and on an EAF baseline it shows each modification a Not Applicable note in place of the form. Assessment Settings hides EAF from a non-EAF baseline and locks an EAF baseline's energy source, with a note saying why. Before the first modification, the baseline switches freely.

**Why:** Infrastructure and real-world constraints make switching a furnace to or from Electric Arc Furnace highly unlikely, so the assessment doesn't model it.

**Where it applies:** The rebuilt module's Expert View and Assessment Settings. Legacy Process Heating's settings are unchanged.

## Energy Validation is optional

**Issue:** [#8900](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8900)

**Decision:** No part of Metered Energy or Designed Energy is required. The step never blocks Assessment or Report. Every input may be left empty; only a negative value is invalid and marks the field and tab. A comparison value that partly entered inputs can't produce, such as one divided by an empty collection time, shows as empty. At least one energy source stays turned on in each form.

**Why:** The legacy module doesn't require any Metered or Designed Energy input either.

**Where it applies:** The rebuilt module's Energy Validation step, its results panel, and the report's Compare PHA Calculations table.

## Reports mark rows only some energy sources use

**Issue:** [#8900](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8900), [#8253](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8253)

**Decision:** When scenarios use different energy sources, reports keep showing every scenario's rows. A row or loss type that only some scenarios use carries the same energy source icon as the results panel, with a legend under the table naming the scenarios and their energy sources. This applies to Result Data, the Executive Summary's energy, emissions and cost tables, and the Input Summary's loss types. The PDF can't draw the icons, so it numbers each marked row, for example "Slag Losses [1]", and lists the notes under the table.

**Why:** PO answer on #8900. A blank cell otherwise looks like missing data rather than a result that energy source doesn't produce.

**Where it applies:** The results panel and the rebuilt module's report and PDF. The Energy Summary covers the baseline only and has nothing to mark. Copied tables leave the icons out.

## Flue Gas and Energy Input Exhaust Gas allow one entry

**Issue:** [#8891](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8891), [#8892](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8892)

**Decision:** The rebuilt Flue Gas and Energy Input Exhaust Gas tabs each hold a single entry. Extra entries in older or imported assessments are left untouched in the saved data and are not shown.

**Why:** Legacy has no Add button on these tabs, so users can only create one entry, from the empty tab. Extra rows can still arrive in older or imported data, where legacy shows a result for each row but the results only ever read the first one. That is correct for the math: flue gas loss is applied once to the whole heat input, so adding up rows would double count.

**Where it applies:** Rebuilt assessments. Legacy already allows one entry from its UI and still shows extra saved rows; it is not changed to block or warn about them.

## Legacy Heat System Efficiency tab formula is not fixed

**Issue:** [#8893](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8893)

**Decision:** The rebuilt Heat System Efficiency tab uses the same gross heat formula as the results. Legacy's tab formula is left as is.

**Why:** When the charge material gives off heat during processing, legacy's tab subtracts that heat in the wrong place and shows a wrong, often negative, gross heat. Legacy's results use the correct formula, so only the number shown on legacy's tab is affected, and legacy is being replaced by the rebuild.

**Where it applies:** The Heat System Efficiency tab. Results in both modules already agree.

## Legacy results bugs are fixed in both modules

**Issue:** [#8987](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8987)

**Decision:** Results bugs found while building the rebuild were fixed in both the legacy and rebuilt modules in one change, so results for some existing assessments change.

- Cooling losses using "Other Gas" or "Other Liquid" now count toward the total cooling loss.
- Extended surface losses now count toward results. They were always counted as 0.
- The auxiliary power total is converted to the assessment's energy unit. It was added without conversion.
- The charge material comparison highlights the correct liquid material fields. Totals don't change.
- Extended surface losses assume a 5 mph wind in Metric assessments too ([#8900](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8900)). Metric read the assumed 5 as 5 km/h, so the same surface showed a lower loss than in Imperial.

**Why:** Until this change, the rebuild matched legacy, bugs included, so the two could be checked against each other. Fixing both together keeps them matching, and existing assessments then change only once, with one release note.

**Where it applies:** Legacy and rebuilt results, reports and exports. Sample assessments that change (baseline / modification):

```
123-1363 extended surface loss       0 → 3.43 / 0 → 3.43 MMBtu/hr
123-1363 gross heat input            31.06 → 35.22 / 22.54 → 26.54 MMBtu/hr
Induction melters - With Aux         gross heat input 1573.42 → 1572.50 / 5972.10 → 5971.04 kWh
Induction melters - Energy Exhaust   gross heat input 1813.37 → 1812.34 / 6471.52 → 6470.40 kWh
123-1363 in Metric, extended surface 3.05 → 3.43 MMBtu/hr (matches Imperial)
```

## Tab markers show entry count and invalid state only

**Issue:** [#9016](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/9016)

**Decision:** Heat balance loss tabs keep legacy's entry-count badge. The badge turns red, with an "has invalid inputs" tooltip, when the tab has invalid inputs. Baseline step tabs show the same invalid marker. Tabs do not show warnings or whether a modification differs from the baseline. In Expert View, a modification's tab that needs review is marked orange until visited: after an energy source change, or after an entry added in another scenario is copied to it ([#8900](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8900)). The orange mark shows ahead of the red one, so a tab an energy source change adds without the required energy entry turns red only after the visit. On the first visit to a tab the change marked, the top of the modification's panel shows a note naming the change (on Operations, pointing to the operating costs for the new energy source), styled like the Not Applicable note and gone once another tab is shown. Energy Input and Energy Input Exhaust Gas hold their required-entry alert until that visit ends, so the alert appears only if the user returns without adding the entry. The marks last for the session only.

**Why:** The markers exist so users can find the errors that block Assessment and Report. Warnings don't block anything and are shown on the form itself. Differences from baseline are already highlighted on each field.

**Where it applies:** Heat balance loss tabs, baseline step tabs and Energy Validation tabs, on large and small screens, and the Expert View tabs.

## Legacy Process Heating stays available after the rebuild ships

**Issue:** [#8471](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8471)

**Decision:** The legacy Process Heating module stays in the app, as Classic View, until a future release removes it. Both modules say so in a notice under their banner and link to the other module: the rebuild's notice can be dismissed on that app instance, Classic View's can't, so users working in Classic View always see that it will be removed and the way back. A modification on a different energy source than the baseline keeps the assessment out of Classic View; the rebuild says so at every modification's energy source control and, while it applies, in a notice under its banner that names those modifications. When the baseline switches to the energy source a modification already has, that modification follows the baseline from then on, so it no longer keeps the assessment out of Classic View.

**Why:** It is a fallback in case users run into problems with the rebuild that need to be rolled back.

**Where it applies:** The whole legacy module. Code outside both modules reads rebuilt assessments as described in [Code outside the module reads a converted copy](#code-outside-the-module-reads-a-converted-copy).

## Material lists are shared and reloaded when an assessment opens

**Issue:** [#8940](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8940)

**Decision:** Each material database (solid, liquid and gas charge materials, atmosphere, wall surfaces, and both flue gas fuel databases) has one in-memory list. Every loss entry, both Expert View sides, the add-material dialogs and the Input Summary read that list. The charge material, atmosphere and wall surface lists reload each time an assessment opens; the flue gas fuel lists already load at app start and refresh on every save.

**Why:** Each entry used to load its own copy once, so a material added in one entry was missing from the others, and the Input Summary showed it blank until the app restarted. Restoring a deleted material from two entries could also add it twice. One shared list keeps every view in step. Reloading on open picks up materials added or deleted elsewhere, such as on the Custom Materials page.

**Where it applies:** The rebuilt module. Legacy still reads its materials straight from the database. Writes from legacy, backup import and the Custom Materials page don't refresh the shared lists yet ([#9122](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/9122)); until they do, those changes appear the next time an assessment opens.

## The PDF report prints temperature symbols and chemical formulas in plain characters

**Issue:** [#8940](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8940), [#9114](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/9114)

**Decision:** In the Process Heating PDF, ℉ and ℃ print as °F and °C, and subscript digits print as plain digits (O₂ as O2). The screen keeps the original symbols.

**Why:** The PDF uses a built-in font that cannot draw ℉, ℃ or subscript digits. A subscript digit also makes the PDF library encode the whole line differently, so every character in it prints wrong, not just the symbol. °F, °C and plain digits print correctly.

**Where it applies:** The rebuilt module's PDF report only. Other modules' reports are tracked on #9114, which should replace this module-level fix with one shared fix.

## Gas Leakage applies to every energy source

**Issue:** [#8940](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8940)

**Decision:** The Gas Leakage tab, its Explore Opportunities measure and its Input Summary section show for every heating equipment configuration, and leakage losses count in the results for every configuration.

**Why:** The rebuild had grouped Gas Leakage with Flue Gas as fuel-fired only, so steam and electrotechnology scenarios hid the tab and dropped any saved leakage entries from their results. Legacy shows the tab for every energy source and always adds leakage to the total heat input, which then raises gross heat input. For example, a steam furnace at 80% system efficiency:

```
losses and charge heat, without leakage = 4.00 MMBtu/hr
gas leakage                             = 0.50 MMBtu/hr
total heat input = 4.00 + 0.50          = 4.50 MMBtu/hr
gross heat input = 4.50 / 0.80          = 5.63 MMBtu/hr  (5.00 when leakage was dropped)
```

**Where it applies:** Heat Balance and Expert View tabs, validation, results, Sankey, JUSTIFI export, Explore Opportunities and the Input Summary. Results for legacy steam and electrotechnology assessments with leakage entries now match the legacy module. No real non-fuel assessment with leakage was available, so the snapshot tests use synthetic fixtures (existing fixtures with a leakage entry added).

## Code outside the module reads a converted copy

**Issue:** [#8940](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8940)

**Decision:** The dashboard summary card and its Quick Report, the folder summary, the report rollup, the JUSTIFI export (from the dashboard and from the legacy share modal) and the Treasure Hunt import each convert a Process Heating assessment into the legacy shape when they load it. The converted copy is never saved. The rebuild saves a setup done mark whenever the assessment or its settings are saved, using the same rule as Report access.

**Why:** Those features calculate from each modification's full copy of the assessment. The rebuild keeps a modification's data in its overrides instead: the calculation fields are a snapshot of the baseline taken at creation, and the other fields fall back to the baseline. So they dropped rebuilt assessments or failed on them, and legacy modifications edited in the rebuild kept a stale copy. They also counted Auxiliary Power, which the rebuild does not use, and the rebuild never saved the setup done mark they check.

**Where it applies:**
- Every Process Heating assessment, including ones never opened in the rebuild, so Auxiliary Power and losses from tabs the energy source hides no longer count on the dashboard, rollup, JUSTIFI export or Treasure Hunt.
- A modification on a different energy source than the baseline is calculated and priced with its own energy source on the dashboard card and its Quick Report, the report rollup and the Treasure Hunt import, matching the rebuild's Report ([#9150](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/9150)). The Quick Report shows a row or section when any scenario uses it, with a placeholder for scenarios that don't, and lists loss entries only a modification has. The rollup's Summary of Energy Sources Used lists a selected modification on another energy source under that source. The JUSTIFI export still calculates every scenario with the baseline's settings, so it lists such a modification without results, from the dashboard and from the rebuild's banner.
- Rebuilt assessments saved before this change have no setup done mark and stay off the dashboard and rollup until they are opened once.
- The sidebar, dashboard card, rollup and Treasure Hunt open an assessment in the rebuild, including one only the legacy module has saved, and new Furnace assessments are created in the rebuild. The dashboard card's Assessment and Assessment Report links open the matching rebuild view. One constant sets this default and can make the legacy module the default again. A user can choose the legacy module for an assessment from the dashboard card or the rebuild's banner, as described in [Classic View stays in sync with the rebuild](#classic-view-stays-in-sync-with-the-rebuild); the choice is remembered on that device, and the sidebar, card, rollup and Treasure Hunt follow it until the user chooses the rebuild again. It isn't carried by export or backup.
- A modification edited in the legacy module is converted from its edited copy, so these features show legacy edits without the assessment being opened in the rebuild.

## Classic View stays in sync with the rebuild

**Issue:** [#9195](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/9195)

**Decision:** Every rebuild save also writes each modification's legacy copy and legacy Explore Opportunities fields from its current data, with a fingerprint of what it wrote. Whenever an assessment is opened or converted, a modification whose legacy copy no longer matches its fingerprint is re-derived from that copy; its auxiliary equipment and loss ids come from its previous data. The last save wins, in either module. The legacy module can't open an assessment with a modification on a different energy source than the baseline, or one the rebuild saved before this change until the rebuild opens it again.

**Why:** The rebuild saves an assessment about 300 ms after opening it, so blocking the legacy module after a rebuild save would remove the fallback after one open. Keeping both sides current lets a user switch modules at any time without losing edits, without changing the legacy module.

**Where it applies:**
- Modifications only. Both modules read and write the same baseline.
- The legacy copy has no auxiliary equipment. The legacy module shows none for a modification, and its metered and designed energy count no auxiliary equipment electricity for it.
- When the legacy module edits the baseline and a modification in one session, the modification keeps the other values its copy held at the time, such as metered energy, even though the baseline changed. Those are the values the legacy module showed for it.
- The legacy module drops the rebuild-only loss entry names on a tab it saves.

## A modification's snapshot never reads from the baseline

**Issue:** [#8940](https://github.com/ORNL-AMO/AMO-Tools-Desktop/issues/8940)

**Decision:** Once a modification has its snapshot of the baseline (saved losses), its losses, operating hours, operating costs, system efficiency and CO2 data come only from the modification. A loss type or field the modification doesn't have counts as none, even when the baseline has it.

**Why:** A new modification copies these fields from the baseline. A field the baseline didn't have yet was saved as "none", so that adding it to the baseline later doesn't change the modification. JSON export and import, backups and the dashboard Copy action drop those "none" entries, so a copied or imported modification picked up the baseline's later values and its results changed. For example, with a cooling loss added to the baseline after the modification was created:

```
before export: modification has no cooling loss   (savings include the 500,000 Btu/hr cooling loss)
after import:  modification has the cooling loss  (savings drop by 500,000 Btu/hr)
```

**Where it applies:** Every rebuilt or migrated modification. Files already exported and copies already made calculate correctly again, since a dropped entry now reads as the "none" it stood for. Auxiliary equipment keeps its own rule: a modification without its own list uses the baseline's.
