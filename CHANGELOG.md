# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/). Before 1.0, minor releases may contain
breaking changes; they are marked as **Breaking**.

Each version starts with its highlight and ends with the Home Assistant release it was
tested with. The section of a version is also the text of its GitHub release, which HACS
and Home Assistant show when they offer the update.

## [Unreleased]

> **Highlight:** ready for Home Assistant 2027.1, which stores the energy settings in a new
> format.

### 🔧 Changed

- **Works with the new energy settings of Home Assistant 2027.1.** Older versions of Energy
  Flow Mapper turn themselves off there and say so under *Repairs*; nothing is changed or
  lost. Update Energy Flow Mapper before or after Home Assistant, both work.
- **Heat stays as it is.** Home Assistant 2027.1 adds heat sources and heat devices. Energy
  Flow Mapper does not show them yet, and keeps them unchanged when you save.
- **Untracked consumption helpers** keep counting correctly with the changed template
  helpers of Home Assistant 2027.1.

## [0.15.0] - 2026-12-29

> **Highlight:** *Solar feeds in here…* now also takes care of the meters above the circuit,
> so a main panel no longer shows less than what is below it.

### ✨ Added

- **The meters above the circuit are set up with it.** A main panel above the solar's
  circuit misses the solar as well. The setup finds these meters, shows each with its value
  now and the new one, and replaces the ticked ones in the same step. It ticks a meter only
  when its last 3 days, or what it is, show for sure that it does not count the solar.
- **A hint for existing setups.** A meter that misses a solar below it gets a hint with a
  button to the setup, also when a circuit is moved below it later. So does a circuit where
  the solar was only placed although its meter does not count it.
- **What to check**, in the dialog and in the README: how to see whether a meter counts the
  solar already, and what to look at after saving.
- **A way out for meters that reset every day and have no total:** the message at untracked
  consumption now suggests a *Utility Meter* helper with *No cycle*.

### 🐛 Fixed

- **A second solar below the same panel** can be set up before the first one is saved.
- **A solar keeps its place** when its meter is replaced by the gross meter of another
  solar. Before, it went back to the free sensors.

*Tested with Home Assistant 2026.10.4 and 2026.12.2 · minimum 2026.10.0*

## [0.14.2] - 2026-12-28

> **Highlight:** when untracked consumption cannot become a device because a meter resets
> every day, the panel now names that meter.

### 🐛 Fixed

- **Untracked consumption as a device names the meter that is in the way.** When it is not
  offered because a meter resets its counter every day, the message now says which meter it
  is and what to use instead. Before, it only listed where to look.

*Tested with Home Assistant 2026.12.2 · minimum 2026.10.0*

## [0.14.1] - 2026-12-23

> **Highlight:** untracked consumption as a device keeps counting while one of its devices is
> unavailable, and goes on without a jump when it is back.

### ✨ Added

- **What is new, in one line:** after an update with something worth knowing, the panel shows
  one short line with a link to the release notes. Close it and it is gone; a new
  installation shows none.

### 🐛 Fixed

- **Untracked consumption as a device copes with unavailable devices.** A child device
  without a value (unplugged, out of reach) stopped the whole device and prevented creating
  one. Now its power counts as 0 and its energy stays at the last known count until it is
  back, without a jump – also when its meter starts again at 0, for example after a power
  cut. The diagram and the card say "without …" meanwhile, as they do for the *Untracked
  consumption* block.
- When a meter that is really needed has no value, the message names it.
- The mark of helpers and of untracked devices is at the top right of a block now, so it no
  longer covers a name on two lines (panel, card and saved image).

*Tested with Home Assistant 2026.10.4 and 2026.12.2 · minimum 2026.10.0*

## [0.14.0] - 2026-12-22

> **Highlight:** untracked consumption as a device – the part of a circuit or of your home
> that no device measures can become a device of its own in Home Assistant's energy
> dashboard, with history and automations, kept up to date automatically.

### ✨ Added

- **Untracked consumption as a device:** what a device or Home does not account for can
  become a device of its own in the energy dashboard, with an energy sensor and, where the
  meters allow it, a power sensor (⋮ → *Track as a device*, or the *Untracked consumption*
  block → *Create as a device*). Its formula follows your energy settings without a jump,
  and the panel removes it when it is no longer needed. Its sensors cannot be members of a
  sum meter, which would count itself. Electricity only.

### 🐛 Fixed

- **External statistics in the card:** a device that is an external statistic (for example
  from a utility portal) no longer makes the card fail when Home Assistant's recorder has not
  cached that statistic yet.

*Tested with Home Assistant 2026.10.4, 2026.11.2 and 2026.12.2 · minimum 2026.10.0*

## [0.13.1] - 2026-12-19

> **Highlight:** small fixes – Ctrl+Z no longer reaches into Home Assistant's dialogs, a
> shared power sensor counts once in a sum meter, and the card takes an empty title in YAML.

### 🐛 Fixed

- **Ctrl+Z stays in the panel:** pressing Ctrl+Z (Cmd+Z) in a Home Assistant dialog the panel
  opened, such as a sensor's settings or a template editor, no longer takes back a change of
  your draft.
- **Sum meters count each sensor once:** when two devices share one power sensor, the power sum
  of *Create sum meter* adds it once instead of twice.
- **Card YAML:** an empty `title:` hides the header and an empty `root:` shows everything, as in
  the editor; a number as title (`title: 2026`) works too. Before, the card showed an error.

*Tested with Home Assistant 2026.10.4 and 2026.12.2 · minimum 2026.10.0*

## [0.13.0] - 2026-12-11

> **Highlight:** the dashboard card takes **your colors** – pick them in the card editor so
> the card matches your dashboard.

### ✨ Added

- **Colors of the dashboard card:** pick colors in the card editor so the card matches your
  dashboard – under *Colors* the devices, groups, block background, block border and text,
  under *Source colors* the sources of the card. A theme color (such as *Teal*) follows light
  and dark mode, an own color (`#3a7bd5`) stays as it is. In YAML, an RGB list
  (`[58, 123, 213]`) works too. Cards without colors look as before.
  Themes and card-mod can set the same colors as `--efm-…` variables.

*Tested with Home Assistant 2026.10.4, 2026.11.2 and 2026.12.1 · minimum 2026.10.0*

## [0.12.0] - 2026-12-03

> **Highlight:** ready for Home Assistant 2026.12 – the gas tab gets **gas devices** like
> water, a battery measured per direction shows in the diagram, and device names follow the
> energy dashboard again. Plus: a solar that feeds in at the house connection.

### ✨ Added

- **Gas devices** (Home Assistant 2026.12 and newer): the gas tab works like the water tab –
  free gas meters, drag and drop, upstream devices, rename, remove and *Replace with …*,
  groups and *Suggest groups*, sum meters, a flow sensor per device and *Create meter* from
  a gas flow sensor (m³/h, ft³/min, …; never gallons), untracked consumption, warnings,
  backups, export and import. The dashboard card can show gas too. A gas meter may count in
  a volume (m³, ft³, …) or in an energy unit (kWh). On older Home Assistant releases the gas
  tab stays as before: gas meters only.
- **Batteries measured per direction** (Home Assistant 2026.12): a battery with a meter for
  each flow – charging from the grid and from solar, discharging to the home and to the
  grid – shows each of them as a block with its energy and its own power sensor, on the card
  too, and Home's calculated consumption counts them. They are changed in Home Assistant's
  energy settings for now; the panel says so.
- **Solar at the house connection:** drag the solar block onto *Home*, or pick *At the house
  connection (not in a circuit)* in *Choose circuit…*. The block leaves the free sensors.
  Tap the solar source to see where a solar feeds in – a circuit or the house connection –
  and *Remove placement* to place it again. Hints about returned energy still show for such a
  solar: the house connection is no circuit that holds it.

### 🔄 Changed

- **Device names like Home Assistant 2026.12:** devices that only share a name – two Shelly
  channels both called "Ceiling light" – keep that name, as the energy dashboard now does;
  the entity part is added only where it tells them apart. Older releases keep the rule of
  2026.11.2.
- **Import and restore keep groups a file does not hold:** a file or backup without gas groups
  (from 0.11, or from Home Assistant before 2026.12) leaves your gas groups as they are, like
  it leaves the gas devices. Exports from Home Assistant before 2026.12 contain no gas keys,
  so 0.11 can still read them.

### 🐛 Fixed

- With Home Assistant 2026.12, a battery measured per direction was missing from the
  diagram, and Home's calculated consumption left it out.

*Tested with Home Assistant 2026.10.4, 2026.11.2 and 2026.12.0 · minimum 2026.10.0*

## [0.11.0] - 2026-11-25

> **Highlight:** a solar that feeds into a circuit or a sub panel is counted right: *Solar
> feeds in here…* builds the circuit's gross meter by a method that fits its meter, and the
> panel watches it afterwards. Plus power sensors, *Replace with …* and hints in the panel.

### ✨ Added

- **Solar feeds in here…** (device ⋮, or the button of a hint): a guided setup for a solar
  that feeds into a circuit or a sub panel, behind the circuit's meter. It builds the
  circuit's **gross meter** – what its devices really use – by one of four methods:
  - *EM meter* (drawn − returned + solar), for a meter that counts import and export apart,
    like a Shelly Pro EM;
  - *Plug or switch* (energy − 2 × returned + solar), for a Shelly plug or switch whose
    *Energy* counts both directions;
  - *Net meter* (meter + solar), for a meter that counts backwards while feeding in;
  - *From power*, the integral of circuit power + solar power, an estimate for any circuit
    whose power has a sign.

  A method is suggested from known Shelly devices or a meter that went below 0 (*Net*);
  when no rule fits, *From power* is suggested, and it counts as verified once the
  circuit's power went below 0. An offered method that is not confirmed is marked *not
  verified* with the reason and can still be chosen; a method whose meters cannot work (a
  meter that starts again at 0 every day, no returned sensor, a `total_increasing` net
  meter, no power sensors) is not offered. The dialog shows each meter's statistics of the
  last 3 days with a switch for meters that start again at 0 every day, the circuit's and
  the solar's power with a live check and *Turn the circuit's power around*, and the
  helpers it creates, with names you can change. *Set up* creates ordinary template and
  integral helpers right away and puts the gross meter in the device's place in the draft.
  - It works on the draft: a device, a solar or a power sensor that is only in the draft
    works too.
  - The solar's energy comes from its power sensor: an integral of a template that holds
    the solar's last power for about 10 minutes while it is `unavailable`, then counts 0.
    *From power* and every gross power read the same held value. The pair is made once per
    solar and reused, and its integrals update every minute. Without a power sensor, the
    solar's own counter is used when its statistics show that it never resets; the gross
    meter then pauses while the inverter is offline at night.
  - Units are converted when the templates render, so a unit that changes later still
    works. The gross energy has the state class `total` and starts at 100 kWh or more.
  - *EM*, *Plug* and *Net* get a live gross power only when the circuit's power is known to
    have a sign; a live power cannot be added to a gross meter later.
  - It stops with the reason and the way on when the meter already holds the solar (also
    through a template, sum, *Combine the state of several sensors*, integral, utility
    meter or derivative helper), the solar's counter may reset, a sensor is disabled, or a
    check could not run.
- **Solar block:** each solar source that is placed nowhere gets a block at the top of the
  free sensors. Drag it onto the circuit the solar feeds into: on a meter that counts the
  solar already it is only placed, on another circuit *Solar feeds in here…* opens with that
  solar (and can just place it when the meter counts the solar already). A placed solar is
  a block below its circuit in the diagram, the list, the card and «Save as image»; drag it
  onto another circuit to move it, or tap it → *Remove placement*. The setup places its
  solar too, whichever way it was opened. A meter that still counts a solar placed
  elsewhere gets a hint with *Replace with …*. Placing changes no energy settings.
- **Safety net for gross meters:** hints at a gross meter of the setup when an hour of the
  last 7 days is clearly off its gross power or falls, when it had no value for more than 1
  hour, and at the solar when the solar's helper counted clearly less or more than the
  solar over a day. Each names the likely cause and what to do, with a link to the README.
  *Dismiss* hides such a hint for that hour or day only; a new event shows again.
- **Power sensors in the panel:** set, change or clear the power sensor of a device (⋮ →
  *Power sensor …*, water: *Flow sensor …*) and of a source (tap it → *Power sensor …*).
  Sensors of the meter's own device come first. Grid and battery offer Home Assistant's
  three variants – *Standard*, *Inverted*, *Two sensors* – each explained in one sentence;
  the live value shows in the draft already, and the list of changes names them.
- **Replace with …:** another meter takes a device's place in one step, with its parent,
  child devices, group and a name you set. One undo step. Without a free sensor it is
  disabled and says so.
- **Hints:** an info mark at a block (also in the list view and in «Save as image»), with
  the text, a button and *Dismiss* in the details. A circuit whose device also counts
  returned energy while you have a solar that no device's meter counts yet (when that
  sensor is enabled and counted lately, or is disabled, the circuit has child devices and
  its power went below −20 W lately; sensors used in the settings never count); children
  that use more than their circuit while you have a solar; a sum that mixes meters that
  start again at 0 every day with others; a power sensor that the meter's device has but
  that is not set. A dismissed hint stays hidden for every admin until *Show ignored
  suggestions again*. Panel only, not on the card.
- **Meters that start again at 0 every day (or week, or month) are recognised:** a fall
  towards 0 (to less than half of the value before, also from below 0) on at least 2 of the
  last 3 days, read from the 5-minute statistics (hourly where those do not reach back).
  With the meter's own power sensor, a fall that its power explains (a circuit exporting
  near 0) is no reset; without one, the fall must be more than twice the meter's usual
  fall. Certain: a utility meter with a cycle, or a `last_reset` that changed.
- **Counted twice:** a device whose meter another device's meter already counts (an input
  of its template or sum helper), but that is not placed below it, gets a warning with the
  meter's name. It never blocks saving.
- **Free sensors already in a meter** (an input of a template or sum of your settings) are
  folded into *Contained in meters*, with the meter they are part of; they can still be
  added. The pickers list them last, with the same note.

### 📦 Changed

- **Create sum meter:** a sum with a solar is no longer created: the dialog explains why
  and offers *Solar feeds in here…* for the devices in it instead. The setup's gross
  meters can be summed like any meter; another member that holds a solar needs the mark
  *is already a gross meter*. Members that start again at 0 now and then are checked when
  they are added and refused (a member whose check could not run is marked *Not checked*
  and can still be summed), and members with different state classes are refused with each
  one's class. With a source and exactly one device, *Replace* with the device's name is
  preselected, because the device is already part of the sum; unticked, it moves below the
  new meter as before. The dialog names the members without a power sensor and says why a
  source keeps a power or flow sum from being created.
- **Category in the Marketplace:** Home Assistant's Marketplace (HACS) lists Energy Flow Mapper
  under *Energy → Meters & monitoring*. Nothing changes in how the integration works.
- **Backup summaries** say «power or flow sensor» for a changed rate sensor.
- **README:** the section *Solar in a circuit or sub panel* explains the methods, what the
  setup builds and how to fix each hint about a gross meter.

### 🐛 Fixed

- **Create meter with a kW power sensor:** the new meter got the unit «kkWh» (thousands of
  kWh) and so moved only in steps of 1 kWh; it now counts in kWh with three decimals.
- **Create meter and Create sum meter** no longer leave a half-made helper behind when its
  setup fails in an unexpected way or the request is cancelled; a sum meter is also removed
  again when its power sum then fails in such a way, so a retry does not make a second one.

### ↩️ Going back to 0.10.x

- 0.10.x still loads the stores of this release – the created helpers (1.3) and the
  suggestions with the dismissed hints (1.3) – and keeps their content. What the setup
  made each helper for is kept in a file of its own that 0.10.x never touches, so it
  survives the downgrade. The gross meters and their helpers stay and keep counting.
- The next time 0.10.x saves the suggestions itself (ignoring a suggestion, *Show ignored
  suggestions again*), it drops the dismissed hints. Back on 0.11 after such a save, they
  show again. The safety net, the sum dialog and the reuse of the solar's energy work as
  before. Helpers made on 0.10.x (*Create meter*, *Create sum meter*) have no such record,
  as on 0.11.
- 0.10.x does not know the solar places (`.storage/energy_flow_mapper.solar_places`) and
  shows no solar blocks; back on 0.11 they are still there.
- Removing the integration while on 0.10.x leaves `.storage/energy_flow_mapper.helper_records`
  behind. It is harmless: 0.11 uses none of its records once the list of created helpers is
  gone. It also leaves `.storage/energy_flow_mapper.solar_places`: a later 0.11 install shows
  those placements again where the solar and the circuit still exist.
- A backup made by this release that changed a source's power sensor shows «source_rate: N»
  (N changed sources) in its summary on 0.10.x.
- Dismissed safety-net hints from a test build of 0.11 are removed once on the update:
  they hid every later event. The same happens to dismissed safety-net hints after going
  back to 0.10.x and up again.

*Tested with Home Assistant 2026.10.4 and 2026.11.2 · minimum 2026.10.0*

## [0.10.1] - 2026-11-18

> **Highlight:** device names follow Home Assistant 2026.11.2 again: meters of one device
> keep apart by their entity name.

### 🐛 Fixed

- **Names of devices with several meters, like Home Assistant 2026.11.2:** when one device owns
  several meters of the same kind (a Shelly Pro EM, an Emporia with many circuits), Home
  Assistant now adds the entity name so they stay apart, for example «Pro EM Channel 1 energy».
  The panel and the dashboard card do the same, in each list on its own; a name you set
  yourself always stays. Before Home Assistant 2026.11.2 nothing changes.
- **Mark helpers** is highlighted while it is on, like *Coverage* and the other switches.

*Tested with Home Assistant 2026.10.4 and 2026.11.2 · minimum 2026.10.0*

## [0.10.0] - 2026-11-17

> **Highlight:** a device without a value no longer hides what is untracked, problems that
> were already in your settings no longer block saving, and two new switches: *Mark
> helpers* and folding the free sensors for more room.

### ✨ Added

- **Fold the free sensors:** the arrow in the header of *Free sensors* folds the column to a
  slim strip with the number of free sensors, so the diagram gets more room; a click on the
  strip opens it again. The browser remembers it. Phones are unchanged.
- **Mark helpers** (off by default): *Mark helpers* above the diagram puts a small mark at
  the top left of every meter that is a helper – ∫ integral, Σ group, { } template, a
  utility meter or another helper – or an external statistic (a cloud). A device's own
  sensor gets no mark. The tooltip names the kind («Helper: integral», also «Created by
  Energy Flow Mapper»), the details always name it («Type: Sensor»), and «Save as image»
  draws the marks when they are on. The browser remembers the choice. On the dashboard
  card: `show_types` (off by default).

### 📦 Changed

- **Problems that were already there no longer block saving:** if your energy settings
  already hold a problem that Home Assistant accepts (for example a meter used as a source
  and as a device, or a source added twice), you can save, import and restore again. Only
  problems your changes add prevent saving. The check before saving lists the problems
  that were already there separately: they stay as they are. The bar at the bottom counts
  only the new ones. A problem that gets worse counts as new (a third copy of a device, a
  meter in one more source, another missing parent).
- **Removing a device whose parent is missing** (or that is part of an old loop) moves its
  children to the top level instead of under the missing parent, so removing never adds a
  problem.
- **Untracked consumption with a device that has no value:** when a child device has no
  value (for example a plug that is unavailable), the untracked value is no longer «–».
  The device measures nothing, so its share counts as untracked, and the block names it:
  «44 W · without TV backlight», from two devices «without 2 devices» with all names in the
  tooltip. The same in the details, the list, on the dashboard card, below Home and in
  «Save as image» (hiding names drops the hint). Without a value of the device itself there
  is still no untracked value. The warning that children use more than their parent still
  needs a value for every child.
- **Coverage at Home** («X % covered by devices») counts a top-level device without a value
  as covering nothing, instead of hiding the share.
- **README on sum meters:** a sub panel plus its solar is only right if the sub panel's
  meter counts both ways; with a meter that counts only what it draws (many Shelly meters),
  the gross value is drawn − returned + solar (a template helper).

*Tested with Home Assistant 2026.10.4 and 2026.11.1 · minimum 2026.10.0*

## [0.9.2] - 2026-11-16

> **Highlight:** the sources show their values too – grid, solar, battery, the home meter and
> water, now or in the period, in the panel and on the dashboard card.

### ✨ Added

- **Values on the sources:** grid import and export, solar, battery and the home meter show
  their power now (from the power sensor in Home Assistant's energy settings) or their energy in
  the selected period; water shows its flow or volume. Like on devices, the value stands in front
  of the sensor name («800 W · Roof PV»). Solar never shows less than 0. In the panel and on the
  dashboard card.

### 🐛 Fixed

- **Save as image** with hidden names keeps the values of the sources and drops only their
  sensor names.
- **Large power values** from 1000 kW show in MW; sensors in GW or TW are understood.

*Tested with Home Assistant 2026.10.4 and 2026.11.1 · minimum 2026.10.0*

## [0.9.1] - 2026-11-12

> **Highlight:** made for phones – the diagram fills the screen, the bottom bar keeps clear of
> on-screen navigation buttons and a tap opens a group. Plus fixes for the home meter, backups,
> groups and device names.

### 📦 Changed

- **More room for the diagram on phones:** the diagram now fills the screen below the
  tabs and the search. The tools sit behind "Tools ▾" and the help text behind "?".
- **Select mode** shows in the bar at the bottom as long as it is on, with "Done" to leave
  it, also before the first block is picked.
- **Tap a group to open it:** the whole block opens or closes a group, not just the small
  arrow; its actions (rename, dissolve, sum meter) are behind ⋮, as with devices.
- **Discard asks first** when the draft has more than one change.
- **Sum meter:** the dialog warns when an entity with that name already exists.

### 🐛 Fixed

- **Device names like Home Assistant (2026.11):** a device without its own name no longer
  gets the device it talks through in front of its name, such as the Zigbee stick
  ("Home Assistant Connect ZBT-2 Plug Aquarium"). As in Home Assistant's energy dashboard,
  only a child device without its own area gets its parent device in front.
- **Removing the home meter could remove the grid:** when the home meter and the grid
  import are the same sensor, "Remove as source" on one no longer removes the other (and
  with it the grid's prices).
- **Restoring an older backup could block saving:** a backup only holds the lists that
  changed back then. If restoring it would now add errors (for example a sensor that is
  both a source and a device), nothing is written and the panel says why. Undoing the
  last save always brings back the settings you had.
- **Groups of devices removed outside the mapper came back** when the device was added
  again later. Saving now also tidies the stored groups.
- **Group names:** duplicate or blank names from a damaged store or an import file are
  cleaned up (blank ones dropped, repeated ones numbered), and names are compared without
  surrounding spaces.
- **A new energy source type** that a future Home Assistant adds no longer leaves the
  panel blank.
- **Bottom bar on phones:** in the companion app on Android with on-screen navigation
  buttons, the bar with the selection or the unsaved changes sat behind the buttons. It
  now keeps clear of them, only where the phone has them. Messages no longer cover its
  buttons or swallow taps, the selection count is no longer cut off, and a disabled
  "Group" says why.
- **Dialogs on phones** fit the screen, long names without spaces wrap, messages show
  inside an open dialog instead of behind it, and "Checking …" can be cancelled.
- **Save as image** no longer cuts off the line below small diagrams, such as the gas tab.
- **Home meter "not current enough" for Today** is only shown when its data really is too
  old, not whenever it has no value.
- **A meter helper that failed half way** is removed again, so creating it can be tried
  again.
- **Draft preview:** using a device added or renamed in the draft as the home meter keeps
  its power sensor and name, as the save does.
- **Dashboard card:** emptying the title in the editor hides the header, as the label
  says. A failed refresh keeps the last diagram with a small hint. A card hidden by a
  visibility condition starts at Home and loads fresh values when it is shown. The start
  field is called "Start at", and groups with the same name show their parent.
- **German:** "Strg+Klick" instead of "Ctrl+Klick".
- **Development:** `scripts/deploy.sh` only copies the files by default and never restarts
  Home Assistant. The release script also checks the card files in the ZIP. The bug report
  form lists groups, sum meters, the water and gas tabs and the dashboard card.

*Tested with Home Assistant 2026.10.4 and 2026.11.1 · minimum 2026.10.0*

## [0.9.0] - 2026-11-11

> **Highlight:** bring order to big trees – fold devices into groups, turn any group into a
> real sum meter, and give gas its own tab. Your unsaved draft now survives leaving the
> panel.

### ✨ Added

- **Gas tab:** gas has its own tab with your gas meters. Assign, replace and remove them
  like water meters; the price and other settings of a replaced meter stay. Each meter
  shows its flow now and its use in a period, in m³ (ft³ with US units) or kWh. Home
  Assistant has no gas devices, so there is nothing to arrange below them.
- **Your draft survives leaving the panel:** unsaved changes are kept in the browser and
  come back when you open the panel again, with the same undo steps, also after a save
  that ran into a conflict. If the energy settings were changed in the meantime, the
  draft is dropped with a message.
- **Groups:** bundle devices of the same parent into named groups in the Electricity and
  Water tabs, and nest groups at any depth. Select blocks (Ctrl/Cmd+click, or *Select* on
  a phone), then *Group*. A collapsed group is one block with the sum of its members; an
  expanded group is a labelled frame. Saved groups start collapsed; a group you expanded
  or created stays open when the panel reloads. Drag devices and groups in and out,
  rename or dissolve a group, or let *Suggest groups from areas* make a start (one group
  per parent and area with at least two ungrouped children). Groups are part of the draft:
  undo, check, one save, backup, restore, export and import (export format version 2;
  version 1 files are still accepted). They are display only and change nothing in the
  energy settings. When a removed device brings two groups of the same name below one
  parent, the moved group gets a number, like *Kitchen (2)*.
- **Sum meters:** *Create sum meter* turns a group, or sensors you pick, into a real meter:
  a Home Assistant sum helper (sensor group, *ignore non-numeric* off, so a member that
  is briefly unavailable makes the sum unavailable instead of dropping). The members move
  below the new meter in the draft. A power or flow sum is created too, only when every
  device in the sum has a power or flow sensor. Mixed Wh and kWh members are converted by
  Home Assistant; members with different state classes are refused. Undoing the draft
  leaves the created helpers in place. This covers a sub panel that measures net of its
  own solar (a gross meter = sub panel + solar).
- **Groups on the dashboard card:** the card shows groups, collapsible by tapping, and
  `root` also accepts a group (`group:<id>`) to show only that group; the card editor
  lists the groups.
- **Clearer when saving is not possible:** the bar at the bottom says how many problems
  prevent saving. The check before saving marks problems that are already in the saved
  settings, and *Show* takes you to the block.

### 📦 Changed

- **Gas is no longer shown in the electricity tab** or on the electricity card. It looked
  as if gas flowed into Home there, but it was never counted in the home consumption.

*Tested with Home Assistant 2026.10.4 and 2026.11.1 · minimum 2026.10.0*

## [0.8.0] - 2026-11-07

> **Highlight:** see at a glance what is wrong and what is missing – Home Assistant's own
> checks right at the device, how much of Home your devices cover, and suggestions where
> they belong. Save the diagram as an image to share it.

### ✨ Added

- **Home Assistant's own checks at the block:** what Home Assistant's energy settings
  report (sensor unavailable, entity gone, wrong unit or state class, negative state,
  excluded from the recorder) is marked at the device, source or home meter, in Home
  Assistant's own words. Also on the dashboard card, without anything about prices.
- **Coverage at Home:** *72% covered by devices*, switchable with *Coverage* above the
  diagram; on the card with the option `show_coverage` (off by default).
- **Suggestions from child devices:** where an integration registers a device as part of
  another one, the panel suggests including it there. *Apply* puts the move into the
  draft, *Ignore* hides the suggestion for every admin (stored in Home Assistant),
  *Show ignored suggestions again* brings them back. Only Home Assistant's child devices
  count, never how a device is connected.
- **Save as image:** the whole diagram of the tab as a PNG, with the period and the date;
  *Hide names* turns devices into *Device 1, 2, …* and leaves out areas and sensor names.

### 🐛 Fixed

- Without a home meter, Home no longer shows a negative sum of the devices (for example
  after a meter was reset); it shows no measured value instead.

*Tested with Home Assistant 2026.10.4 and 2026.11.0 · minimum 2026.10.0*

## [0.7.0] - 2026-11-04

> **Highlight:** see what your whole home uses – and how much of it no device covers yet.
> With Home Assistant 2026.11, assign the new home meter right at Home.

### ✨ Added

- **Home meter** (Home Assistant 2026.11 or newer): assign, replace or remove the whole-home
  meter at Home – drop a free sensor on *+ Home meter* or tap it. A device that is your
  main meter can become the home meter in one step (*Use as home meter*); its child devices
  move up a level, and it keeps its name.
- **Home consumption** at Home: measured by the home meter, or for a period calculated
  from grid, solar and battery. Below Home, *Untracked consumption* shows what no
  top-level device covers, with a warning when the devices use clearly more than the home.
  This also works on Home Assistant 2026.10, without a home meter.
- Meters whose data is hours behind (for example from a utility portal) give no home value
  instead of a misleading one; Home names the meter.
- The same on the dashboard card.

### 📦 Changed

- Terms like in Home Assistant: *upstream device*, *child devices* and *untracked
  consumption* (before: parent device, sub-devices, not tracked individually), in all four
  languages.
- With Home Assistant 2026.11 or newer, a device without its own name is named after its
  device (with the upstream device in front), the same way the energy dashboard does it.

*Tested with Home Assistant 2026.10.4 and 2026.11.0 · minimum 2026.10.0*

## [0.6.0] - 2026-11-04

> **Highlight:** large energy trees stay readable – switch the diagram to vertical, and
> find Energy Flow Mapper directly in HACS.

![The diagram in the vertical view: sources on the left, then Home, then the devices in columns](https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/vertical-light.png)

### ✨ Added

- **Vertical diagram** for large energy trees: the buttons *Horizontal* and *Vertical*
  above the diagram run the tree top-down or from left to right, with the devices of a
  level stacked below each other. Your browser remembers the choice.
- Card option `orientation` (`horizontal` or `vertical`), also in the card editor.

### 📦 Changed

- Energy Flow Mapper is in the HACS default list now: search for it in HACS. The README
  keeps the custom repository steps as a fallback.

*Tested with Home Assistant 2026.10.4 and 2026.11.0b5 · minimum 2026.10.0*

## [0.5.0] - 2026-10-25

> **Highlight:** a dashboard card for everyone – your device tree, read-only, on any
> dashboard.

![Two dashboard cards: the energy flow of 30 days and the water flow now](https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/card-light.png)

### ✨ Added

- **Dashboard card** `custom:energy-flow-mapper-card`: the device tree of electricity or
  water on any dashboard, read-only and for every user. Period (now, today, 7 or 30
  days), start at a device, sources and untracked consumption on or off, title; tap a
  device to open its history. Set up in the card editor; it comes with the integration
  without adding a resource.
- A read-only command for the card, which users who are not admins may use too. It
  returns the tree, names and consumption only, never prices or costs.

*Tested with Home Assistant 2026.10.4 · minimum 2026.10.0*

## [0.4.0] - 2026-10-25

> **Highlight:** water meters from flow sensors, undo in the draft, and a search for big
> diagrams.

### ✨ Added

- "Create meter" for flow sensors without a water meter in the Water tab: an integral
  helper that counts litres (or the unit of the flow) and is shown as water.
- "Undo change" in the bar at the bottom, and Ctrl+Z, take back the last change of the
  draft.
- "Find device" above the diagram: matching devices are highlighted, collapsed parents
  open, and Enter moves from match to match.

### 🐛 Fixed

- A zoom made before the diagram had its size is no longer replaced by the first fit.
- The diagram fits into the window again; since the tabs came in 0.3.0 it reached
  below the bottom edge.

*Tested with Home Assistant 2026.10.4 · minimum 2026.10.0*

## [0.3.0] - 2026-10-25

> **Highlight:** water joins electricity – its own tab for water devices and water meters.

### ✨ Added

- **Water** tab: the water devices of the energy dashboard as their own diagram, edited
  like electricity devices (include, move to the top level, rename, remove, add free
  water meters and external volume statistics with their flow sensor).
- Water meters as sources: assign, replace (prices stay) and remove.
- Flow now, and water per period in litres and m³ (gallons with US units). Warnings
  when sub-devices used more than 5 % and 10 L more than their device.
- Export and import include the water devices; files exported with 0.2.0 still import
  and leave the water devices as they are.
- HACS installs the release ZIP (`zip_release`), so the download count of a release
  shows roughly how often it was installed.

*Tested with Home Assistant 2026.10.4 · minimum 2026.10.0*

## [0.2.0] - 2026-10-24

> **Highlight:** your energy settings as a file – export, import, and as many backups as
> you like.

### ✨ Added

- Option "Backups to keep" (5 to 100, default 20) under Settings → Devices & services →
  Energy Flow Mapper → Configure.
- Export of the current energy sources and devices, or of any backup, as a JSON file from
  the Backups dialog.
- Import of such a file: it is checked like a draft, the changes are shown for
  confirmation, and the current settings are backed up first.
- README section about where backups are kept and how they get into Home Assistant
  backups.

*Tested with Home Assistant 2026.10.3 · minimum 2026.10.0*

## [0.1.0] - 2026-10-23

> **Highlight:** first public beta – the energy dashboard as a diagram you can edit by
> drag and drop.

### ✨ Added

- Admin panel **Energy Flow Mapper** in the sidebar that shows the energy dashboard
  configuration as a diagram: sources, Home and devices as blocks, arranged
  automatically, with arrows from each device to the devices it includes. Zoom and move
  with the mouse wheel, by dragging or with two fingers.
- Live power and energy per period (now, today, 7 days, 30 days): blocks, Home and arrow
  widths follow the value; devices with sub-devices show the consumption that is not
  tracked individually.
- Plausibility warnings when sub-devices used clearly more energy than their device
  (more than 5 % and 0.1 kWh).
- Edit by drag and drop or the ⋮ menu: include a device in another one, move it to the
  top level, rename or remove it. While dragging, valid targets are highlighted.
- Free sensors: unused energy meters and external energy statistics (e.g. from energy
  supplier portals) can be added as devices.
- Sources: drag a free sensor onto grid import, grid export, solar or battery, or tap a
  source to assign, replace or remove its sensor. Prices of the grid connection stay.
  Gas and water sources are shown only.
- Meters for power sensors without an energy meter: "Create meter" adds an ordinary
  integral helper (it keeps working without Energy Flow Mapper) and puts it into the
  draft; helpers created by the panel are labelled.
- Changes are collected in a draft, checked (loops, missing parents, duplicates, a
  sensor used as source and device or by two sources, and what Home Assistant itself
  would reject) and saved in one step after a confirmation. Every save stores a backup
  first (the last 20 are kept); "Undo last save" and "Backups" restore an earlier state.
- Saving is refused when the energy settings were changed elsewhere in the meantime;
  the panel reloads and keeps the draft.
- Repair issue and disabled editor when the energy settings of the Home Assistant
  release are not supported.
- Diagnostics with counts only (no entity names).
- English, German, French and Italian; light and dark theme; phone layout.

*Minimum Home Assistant 2026.10.0*
