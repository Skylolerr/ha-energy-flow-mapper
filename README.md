<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/banner-dark.png">
    <img alt="Energy Flow Mapper – a visual editor for the Home Assistant energy dashboard" src="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/banner-light.png" width="900">
  </picture>
</p>

<p align="center">
  <a href="https://hacs.xyz/"><img alt="HACS default" src="https://img.shields.io/badge/HACS-default-41BDF5?logo=homeassistantcommunitystore&logoColor=white"></a>
  <a href="https://github.com/Skylolerr/ha-energy-flow-mapper/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Skylolerr/ha-energy-flow-mapper?sort=semver&color=0c63b8"></a>
  <img alt="Home Assistant 2026.10 or newer" src="https://img.shields.io/badge/Home%20Assistant-2026.10%2B-18BCF2?logo=homeassistant&logoColor=white">
  <a href="https://github.com/Skylolerr/ha-energy-flow-mapper/actions/workflows/validate.yml"><img alt="Validate" src="https://github.com/Skylolerr/ha-energy-flow-mapper/actions/workflows/validate.yml/badge.svg"></a>
  <a href="https://github.com/Skylolerr/ha-energy-flow-mapper/actions/workflows/tests.yml"><img alt="Tests" src="https://github.com/Skylolerr/ha-energy-flow-mapper/actions/workflows/tests.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/Skylolerr/ha-energy-flow-mapper?color=555"></a>
</p>

<p align="center">
  <a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=Skylolerr&repository=ha-energy-flow-mapper&category=integration"><img alt="Open this repository in HACS" src="https://my.home-assistant.io/badges/hacs_repository.svg"></a>
  <a href="https://my.home-assistant.io/redirect/config_flow_start/?domain=energy_flow_mapper"><img alt="Set up Energy Flow Mapper" src="https://my.home-assistant.io/badges/config_flow_start.svg"></a>
</p>

**Not another energy card – a visual editor that maps your sensors into the Home
Assistant energy dashboard.** Energy Flow Mapper shows your energy configuration as a
diagram – sources at the top, your home in the middle, devices below – and lets you
change it by drag and drop: which device is included in which, which sensor is your grid,
solar, battery or water meter, and which meters are not used yet.

Because it edits Home Assistant's own settings, Home Assistant shows the result everywhere:
the energy dashboard's **Sankey card** draws the same tree, with each device flowing out of
the one it is included in and the untracked rest of each circuit, and the device graphs
count nothing twice.

> [!NOTE]
> **Beta.** Breaking changes are possible before 1.0. Every save keeps a backup of your
> previous energy settings, so you can always go back.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/diagram-dark.png">
    <img alt="The Energy Flow Mapper panel: sources at the top, Home in the middle, devices below, free sensors on the left, details on the right" src="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/diagram-light.png">
  </picture>
</p>

## See it in action

<table>
  <tr>
    <td width="50%"><img alt="Switching between now, today, 7 days and 30 days: values and arrow widths follow" src="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/periods.gif"></td>
    <td width="50%"><img alt="Dragging the coffee machine onto Office; the possible targets light up" src="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/drag.gif"></td>
  </tr>
  <tr>
    <td><b>Live and per period.</b> Power now, or energy of today, 7 or 30 days – arrow widths follow the value.</td>
    <td><b>Drag and drop.</b> Drop a device onto another one to include it there; valid targets light up.</td>
  </tr>
  <tr>
    <td colspan="2"><img alt="Switching from the electricity tab to the water tab, the gas tab and back" src="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/tabs.gif"></td>
  </tr>
  <tr>
    <td colspan="2"><b>Electricity, water and gas.</b> Each has its own tab with its own meters and free sensors.</td>
  </tr>
  <tr>
    <td colspan="2"><img alt="Grouping two devices: Ctrl+click Heat pump and Backup heater, click Group, name it Basement, then collapse the new group to one block with its sum" src="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/groups.gif"></td>
  </tr>
  <tr>
    <td colspan="2"><b>Groups.</b> Select devices, group them, and fold the group into one block with its sum.</td>
  </tr>
</table>

## Features

**See your setup**

- **Diagram of your energy dashboard** – sources, Home and devices, arranged
  automatically; zoom and move with the mouse wheel, by dragging or with two fingers.
  A large tree stays readable: *Vertical* runs it from left to right instead of top-down.
- **Live power and energy per period** – now, today, 7 days or 30 days. Every device with
  child devices shows its *untracked consumption*.
- **The whole home** – Home shows what the house used: measured by a home meter, or
  calculated from grid, solar and battery. Below it, the *untracked consumption* that no device covers yet. With
  Home Assistant 2026.11 or newer you can assign the home meter here too, or turn a
  device into it.
- **Names and terms like Home Assistant** – upstream device, child devices, untracked
  consumption; with Home Assistant 2026.11 or newer, devices are named after their device,
  as in the energy dashboard.
- **Coverage** – Home shows how much of the house the devices cover, for example
  *72% covered by devices*. Switch it off with *Coverage* above the diagram.
- **Mark helpers** (off by default) – *Mark helpers* above the diagram puts a small
  mark at the top right of every meter that is a helper (∫ integral, Σ group, { } template,
  utility meter, other helpers) or an external statistic (a cloud). A device's own sensor
  gets no mark. The details always name the type.
- **Home Assistant's own checks** – what the energy settings of Home Assistant report
  (sensor unavailable, entity gone, wrong unit, …) is marked right at the block, in Home
  Assistant's own words.
- **Plausibility warnings** – a device is flagged when its child devices used clearly more
  than it did (more than 5 % and 0.1 kWh, water 10 L) – usually a wrong assignment.
- **Hints** – a small info mark at a block points out what is easy to miss: a circuit that
  probably has a solar feeding into it, a sum that mixes meters that start again at 0 every
  day with others, a power sensor that the meter's device has but that is not set, and a
  gross meter of *Solar feeds in here…* whose statistics look wrong (see
  [Hints about a gross meter](#hints-about-a-gross-meter)). The details explain it and
  offer a button; *Dismiss* hides a hint for good (a gross meter's hint for that hour or
  day only). Hints only explain, they never change anything, and they show in the panel
  only, not on the card.
- **Find a device** – the search field highlights matches, opens collapsed devices and
  moves to them.
- **Groups** – bundle devices of the same parent into named groups, nested as deep as you
  like. A collapsed group is one block with the sum of its members; expanded, it is a
  labelled frame. Handy for big, flat trees (electricity and water).

**Change it safely**

- **Drag and drop** (or the ⋮ menu on phones) – include a device in another one, move it to
  the top level, rename or remove it.
- **Replace a device** – ⋮ → *Replace with …* puts another meter in a device's place in one
  step: it takes over the parent, the child devices, the group and a name you set.
- **Sources** – drop a sensor onto grid import, grid export, solar, battery, water or gas.
  Prices and compensations of an existing source stay as they are. Each source shows its
  power now (from the power sensor in the energy settings) or its energy in the period.
- **Power sensors** – set or change the power sensor of a device (⋮ → *Power sensor …*,
  water: *Flow sensor …*) or of a source (tap it → *Power sensor …*). Sensors of the
  meter's own device come first. Grid and battery offer the three variants of Home
  Assistant's energy settings – *Standard*, *Inverted* and *Two sensors* – each explained
  in one sentence. The block shows the live value right away, in the draft already.
- **Free sensors** – energy and water meters and external statistics (for example from
  your supplier's portal) that are not in the dashboard yet, added with one drag. Sensors
  that a meter of your settings already contains (an input of its template or sum helper)
  are folded into *Contained in meters*, with the meter they are part of. The arrow in
  the header folds the column to a slim strip when you need more room for the diagram.
- **Meters for power and flow sensors** – "Create meter" turns a power sensor (a UPS, PoE
  ports, …) or a flow sensor into an ordinary integral helper and puts it in the diagram.
- **Suggestions from child devices** – where an integration registers a device as part of
  another one (an outlet of a power strip, a channel of a multi-channel meter), the panel
  suggests including it there. *Apply* puts it into the draft, *Ignore* hides it for every
  admin. Nothing changes by itself, and connections such as a Zigbee stick never count.
- **Sum meters** – *Create sum meter* turns a group (or sensors you pick) into a real Home
  Assistant sum helper that becomes a device in the energy dashboard, with the members
  below it. With a source and exactly one device, *Replace* (with the device's name) is
  preselected: the new meter takes the device's place, because the device is already
  part of the sum. The dialog names members without a power sensor, refuses members that
  start again at 0 now and then and a mix of state classes, and sends a sum with a solar
  to *Solar feeds in here…*.
- **Untracked consumption as a device** – turn what a device (or Home) does not account
  for into a device of its own, with energy and, where possible, power sensors. See
  [Untracked consumption as a device](#untracked-consumption-as-a-device).
- **Solar in a circuit** – drag the solar block onto the circuit a solar feeds into:
  *Solar feeds in here…* builds the gross meter of a circuit or sub panel with a solar
  behind its meter, by a method that fits the meter, and watches it afterwards; the
  diagram then shows the solar below its circuit. See
  [Solar in a circuit or sub panel](#solar-in-a-circuit-or-sub-panel).
- **Draft, check, save** – changes are collected in a draft and checked (loops, missing
  parents, duplicates, a sensor used twice) before anything is written. A device whose
  meter another device's meter already counts, but that is not placed below it, gets a
  warning. *Undo change*
  takes back a step, and every save stores a backup first. Leave the panel and come back:
  your unsaved draft is still there.

**Everywhere**

- **Dashboard card** – the same tree, read-only, on any dashboard and for every user;
  groups open and close by tapping, and the card can start at a group.
- **Save as image** – the whole diagram as a PNG for a question, a forum post or your own
  records; *Hide names* turns devices into *Device 1, 2, …* and leaves out areas and
  sensor names. The image is made in your browser and sent nowhere.
- **Water tab** – water devices and meters, in litres and m³ (gallons with US units).
- **Gas tab** – your gas meters with their use, in m³ (ft³ with US units) or kWh; assign,
  replace and remove them. With Home Assistant 2026.12 or newer it also holds your **gas
  devices**, arranged like water devices (groups, sum meters, flow sensors, *Create meter*
  from a gas flow, the card); before 2026.12 Home Assistant has no gas devices.
- **Batteries measured per direction** (Home Assistant 2026.12) – a battery with a meter
  for each flow (charging from grid and solar, discharging to home and grid) shows each
  flow as a block, and Home counts them. Change such a battery in the energy settings of
  Home Assistant.
- **Backups, export and import** – restore any earlier state or keep a copy elsewhere.
- **English, German, French and Italian**, light and dark theme, phone layout.

## Installation

1. **HACS:** open HACS, search for **Energy Flow Mapper**, download it and restart Home
   Assistant. *Open this repository in HACS* above takes you straight there.
2. **Set up:** click *Set up Energy Flow Mapper* above, or Settings → Devices & services →
   **Add integration** → **Energy Flow Mapper**.
3. **Open the panel:** **Energy Flow Mapper** appears in the sidebar for admins. The setup
   itself does not change your energy settings.

Requires Home Assistant **2026.10.0** or newer. The panel is for admins; the dashboard
card is for everyone.

<details>
<summary>As a custom repository</summary>

If HACS does not find it yet, add `https://github.com/Skylolerr/ha-energy-flow-mapper`
under HACS → ⋮ → **Custom repositories** with type **Integration**, then download
**Energy Flow Mapper** and restart Home Assistant.
</details>

<details>
<summary>Manual installation</summary>

Copy `custom_components/energy_flow_mapper` into the `custom_components` folder of your
Home Assistant configuration and restart Home Assistant.
</details>

### Options

Settings → Devices & services → Energy Flow Mapper → **Configure**:

| Option | Default | Meaning |
|---|---|---|
| Backups to keep | 20 | How many backups of your previous energy settings are kept, 5 to 100. If you lower it, the oldest backups beyond the new number are deleted. |

## Dashboard card

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/card-dark.png">
    <img alt="Two dashboard cards: the energy flow of 30 days and the water flow now" src="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/card-light.png">
  </picture>
</p>

The card shows a device tree on a dashboard. It only shows – editing stays in the panel –
and every user who can see the dashboard sees it, like Home Assistant's own energy
dashboard. Tap a device to open its history.

Add it in the dashboard editor: *Add card* → search for **Energy Flow Mapper**. It comes
with the integration; there is no resource to add. In YAML:

```yaml
type: custom:energy-flow-mapper-card
kind: electricity      # water, or gas (Home Assistant 2026.12 and newer)
period: today          # now, today, week or month
root: sensor.kitchen_energy   # optional: only this device (or group:<id>) and everything below it
title: Kitchen         # optional; an empty title hides the header
orientation: vertical  # horizontal (top-down, default) or vertical (left to right)
show_sources: true     # sources before Home (not with root)
show_untracked: true   # blocks for untracked consumption
show_coverage: false   # "72% covered by devices" at Home (electricity, off by default)
show_types: false      # small mark on helpers and external statistics (off by default)
colors:                # optional: own colors; unset ones follow the theme
  devices: teal
  background: "#1e2a33"
source_colors:         # optional: grid_import, grid_export, solar, battery_charge,
  solar: amber         #   battery_discharge, water, gas
```

**Colors.** Without colors the card follows your Home Assistant theme, as before. To
match a dashboard, pick colors in the editor under *Colors* (devices, groups, block
background, block border, text) and *Source colors*. A theme color name such as `teal`,
`amber` or `primary` follows light and dark mode; an own color such as `#3a7bd5`,
`rgb(58, 123, 213)` or the list `[58, 123, 213]` (as other cards write it) stays as it is. An emptied field goes back to the theme color, and a
value that is no color is ignored. Themes and card-mod can set the same colors for all
cards: `--efm-device-color`, `--efm-group-color`, `--efm-block-background`,
`--efm-block-border`, `--efm-text-color`, `--efm-secondary-text-color` and
`--efm-<source>-color` (for example `--efm-grid-import-color`); a color set in the card
wins.

A tree wider than the card is shown at half size at least; then the card scrolls
sideways and starts at Home. With many devices, `vertical` keeps the tree narrow and
makes the card taller. Values are read again every minute; power and flow *now* follow
the sensors live.

## Using the panel

| To … | Do this |
|---|---|
| Include a device in another one | Drag its block onto the other block, or ⋮ → *Move to …* |
| Move a device to the top level | Drag it onto **Home**, or ⋮ → *Move to …* → *Top level* |
| Add a meter as device | Drag it from *Free sensors* into the diagram, or *Add* |
| Assign a source | Drag a free sensor onto *+ Grid import*, *+ Solar*, … or tap the source |
| Replace or remove a source | Tap the source block |
| Edit water devices and meters | Open the *Water* tab; everything works as for electricity |
| Assign, replace or remove a gas meter | Open the *Gas* tab; *Add* a free gas meter or tap the meter |
| Get a meter for a power sensor | *Power only* → *Create meter* |
| Get a water meter for a flow sensor | *Water* tab → *Flow only* → *Create meter* |
| Track the untracked consumption as a device | ⋮ on a device with child devices → *Track as a device*, or tap its *Untracked consumption* block (or **Home**) → *Create as a device* |
| Group devices | Ctrl/Cmd+click several blocks (on a phone: *Select*, then tap them) → *Group* → name |
| Add a device to a group | Drag its block onto the group |
| Take a device out of a group | Drag it out of the frame onto its parent |
| Open or close a group | Tap it |
| Rename or dissolve a group | ⋮ on the group → *Rename* or *Dissolve group* (members stay) |
| Group devices by area | *Suggest groups from areas* in the toolbar |
| Create a sum meter | ⋮ on a group → *Create sum meter*, or ⋮ on a device to pick sensors freely |
| Put another meter in a device's place | ⋮ → *Replace with …* → pick the meter |
| Set the power sensor of a device | ⋮ → *Power sensor …* (water: *Flow sensor …*) |
| Set the power sensor of a source | Tap the source → *Power sensor …* (water and gas: *Flow sensor …*) |
| Count a solar that feeds into a circuit | Drag the solar block (top of the free sensors) onto the circuit, or ⋮ on the circuit → *Solar feeds in here…* |
| Move or remove a placed solar | Drag its block onto another circuit; tap it → *Remove placement* |
| Read or hide a hint | Tap the block with the info mark; *Dismiss* hides it for good (a gross meter's hint for that event only) |
| Show one group on a dashboard | Card option `root: group:<id>`, or pick the group in the card editor |
| Find a device in a big diagram | Type in *Find device*; Enter goes to the next match |
| Take back a change of the draft | *Undo change* in the bar at the bottom, or Ctrl+Z |
| See energy instead of power | Switch *Now* to *Today*, *7 days* or *30 days* |
| Use a suggestion | Tap the device with the light bulb → *Apply* (or *Ignore*) |
| Bring back ignored suggestions and dismissed hints | *Show ignored suggestions again* in the help line above the diagram |
| Share or keep a picture | *Save as image*, optionally with *Hide names* |
| Save | *Save* in the bar at the bottom, check the list of changes, confirm |
| Go back | *Undo last save* or *Backups* → *Restore* |
| Keep a copy elsewhere | *Backups* → *Export current settings*, or *Export* next to a backup |
| Bring a copy back | *Backups* → *Import from file …*, check the list of changes, confirm |

> [!TIP]
> **Nothing is written until you save.** The bar at the bottom shows how many changes your
> draft has; *Undo change* takes back the last one, *Discard* throws the draft away.

<details>
<summary>Good to know</summary>

- **"Create meter" acts at once:** the integral helper is created immediately (not on
  save) and appears under Settings → Helpers. It is an ordinary Home Assistant helper and
  keeps working without Energy Flow Mapper; the panel labels helpers it created. Undoing
  the change in the draft does not delete the helper; it stays a free sensor. A water
  meter counts in the unit of the flow (L/min gives litres, m³/h gives m³) and is shown
  as water, so the energy dashboard accepts it.
- **Energy values** come from the Home Assistant statistics, like in the energy
  dashboard: *Today* is at most a few minutes old, *7 days* and *30 days* go up to the
  last full hour. New meters only have values from the time they were created.
- If someone changes the energy settings elsewhere while you edit, saving is refused and
  the panel reloads; your draft is kept and checked again.
- **Groups exist only in Energy Flow Mapper.** Home Assistant's energy dashboard does not
  know them; it only sees a sum meter as a normal device. Groups are display only and are
  stored in `.storage/energy_flow_mapper.groups`; they are included in backups and in
  exports.
- **Sum meters act at once, too:** the helpers are created immediately (not on save) and
  appear under Settings → Helpers; undoing the draft leaves them in place. They are Home
  Assistant sum helpers with *ignore non-numeric* off. Mixed Wh and kWh members are
  converted by Home Assistant; members with different state classes are refused (the
  dialog lists each member's class), and so are external statistics (a helper cannot sum
  them). A power or flow sum is created only when every member is a device with a power
  or flow sensor. A source in the sum keeps the power or flow sum from being created (the
  sign of grid and battery power depends on the direction, and a water source's flow
  cannot join a flow sum); the dialog says so. A solar never goes into a sum: see
  [Sum meters and solar](#sum-meters-and-solar).
- **Meters that start again at 0 every day** (the daily energy of many micro inverters,
  utility meters with a cycle, meters whose `last_reset` changes) are recognised: a meter
  that fell towards 0 – to less than half of the value before, from above or from
  below 0 – on at least 2 of the last 3 days. A fall that the meter's own power sensor
  explains (a circuit exporting near 0) is no reset; without a power sensor, the fall must
  be more than twice the meter's usual fall. In a sum, such a meter would make the sum drop at
  each of its resets, and Home Assistant would count the whole sum again, so the sum
  dialog checks every member when you add it and refuses the ones that reset; a member it
  could not check (too few statistics, a busy recorder) is marked *Not checked* and can
  still be summed. A hint points out such a sum made elsewhere. *Solar feeds in here…*
  uses the same check for its inputs.
- **Replace with …** is one step of the draft: *Undo change* takes it back as a whole.
  Without a free sensor to take the place, it is disabled and says so.
  The new meter keeps its own name unless you had set one for the old meter, and it does
  not take over the old meter's power sensor. The old meter keeps its history in Home
  Assistant; it is only removed from the energy settings.
- **Your draft survives leaving the panel:** the browser keeps it until you save or
  discard it. If the energy settings were changed in the meantime, it cannot be applied
  any more and is dropped with a message. After a save conflict the panel reloads, keeps
  the draft and stores it for the new settings. A kept draft brings back its undo steps;
  older drafts without them come back one change per step.
- **When saving is not possible,** the bar at the bottom says how many problems prevent
  it. The check before saving lists them, marks problems that are already in the saved
  settings, and *Show* takes you to the block.
</details>

## Untracked consumption as a device

The *untracked consumption* of a device (its meter minus its child devices) or of Home (the
home consumption minus the top-level devices) is normally only a number in the panel and on
the card. You can make it a real device in the energy dashboard instead: "Kitchen
untracked" below "Kitchen", or "Home untracked" at the top level. Then it shows everywhere
Home Assistant shows devices – the energy dashboard with its Sankey card, history,
statistics and automations. Electricity only.

**Create it.** ⋮ on a device with child devices → *Track as a device*, or tap its
*Untracked consumption* block or **Home** → *Create as a device*. The dialog proposes a
name, lists what is subtracted and says whether there will be power. *Create* makes the
helpers right away and puts the device into your draft; *Save* adds it to the energy
dashboard.

- **Energy** (kWh) always. It starts at 0 and has no history from before.
- **Power** (W) when the parent and every other device below it have a power sensor; for
  Home, that takes a home meter with a power sensor and a power sensor on every top-level
  device. If that becomes true later, *Add power* in the device's menu adds it.
- It is not offered when an external statistic is involved (a helper cannot read it), a
  meter it would count starts again at 0 every day (the device itself, a device below or,
  for Home, a source such as a solar's daily yield), or – for Home – the home consumption
  is not known. For a meter that starts again at 0 every day, use the device's total instead.
  If it has none, create a *Utility Meter* helper for it with the reset cycle *No cycle* (one
  with a cycle starts again at 0 as well; keep *Periodically resetting* on), then ⋮ →
  *Replace with …*.

**It follows your settings.** Add, move or remove devices – in the panel, on Home
Assistant's energy page, by a restore or an import – and the formula follows without a
jump in the energy. It can be below 0 when the devices below count more than the parent. A
rest device (marked in the diagram) moves only with its parent, takes no child devices, and
cannot be a member of a sum meter or a group; its parent no longer shows a separate
untracked block.

**Devices that are unavailable for a while** (unplugged, out of reach) do not stop it. In
the power they count as 0, so what they use is untracked meanwhile, and the diagram says
"without …". In the energy they stay at their last count after two minutes (until then the
energy has no value). When they are back, their live count is used again: what they counted
meanwhile is taken off, and a meter that started again at 0 makes no jump (that takes two
minutes to tell). What a device used while it was missing is not taken off if it was
missing already when you created the untracked device or put it below its parent. Only the
meter of the device itself (for Home: its sources) is needed all the time.

**Remove it.** ⋮ on the device → *Remove*, then *Save*: its helpers are deleted. When its
parent leaves the settings or has no other device below it any more, the panel removes it
with the next save and says so in the list of changes. If you removed it on Home
Assistant's energy page, its helpers stay: the panel shows a hint with *Delete helpers*,
and nothing else deletes them, not even a later save. The same goes for its power helper
when you change or clear its power sensor there (*Delete power helper*). *Undo last save*
or restoring a backup brings it back with the same entity IDs, its power helper too. A
device you create but never save (the draft discarded) has its helpers deleted by a save
a day later; until then another browser's draft may still hold it.

You can rename the helpers' entity IDs; put the new IDs into the energy settings on Home
Assistant's energy page, and the formulas follow.

The sensors are ordinary template helpers under Settings → Helpers. They keep working
without Energy Flow Mapper, but then nothing updates their formulas any more.

> [!NOTE]
> A meter below that is reset without being unavailable first, or replaced by one with a
> higher count, makes the untracked consumption jump once by that amount.

## Solar in a circuit or sub panel

Home Assistant's energy dashboard knows sources only at the top. When a solar – a balcony
solar, a micro inverter – feeds into a circuit or a sub panel, the devices there use its
energy before it reaches the circuit's meter. The meter shows less than they use, or even
goes negative, and the child devices seem to use more than their circuit. What they
really use is the **gross** value: what the circuit takes from the house plus what the
solar produces in it.

*Solar feeds in here…* builds a gross meter for such a circuit: ⋮ on the circuit's device
(or the button of a hint), once there is a solar source. It only creates
ordinary Home Assistant helpers and puts the gross meter in the device's place in your
draft; you check and save as usual.

### The solar block

Add the solar as a source first, as Home Assistant wants it. Each solar source that is not
placed yet then has a block at the top of the free sensors (*Roof solar: where does it
feed in?*). Drag it onto the circuit the solar really feeds into:

- On a meter that counts the solar already (a gross meter you made yourself, or one the
  setup made), the solar is only **placed** there; nothing is built.
- On any other circuit, *Solar feeds in here…* opens with that solar. *Set up* builds the
  gross meter and places the solar at it. If the circuit's meter counts the solar already
  (for example a meter wired so that it never sees the solar), *My meter already counts
  the solar* only places it.

Without dragging (on a phone, or with the keyboard), *Choose circuit…* on the block lists
the circuits. Without a solar source the free sensors say so, with *Add solar production*.
The meters around the solar's circuit miss the solar as well; the setup handles them in
the same step, see [The meters above the circuit](#the-meters-above-the-circuit). The solar
stays placed at its circuit; drag the block to move it.

A placed solar is a block below its circuit, in the solar colour with its current value,
in the diagram, the list, the dashboard card and «Save as image». It only shows where the
solar sits: Home Assistant's energy settings do not change, and the solar stays a source
at the top. Placing is saved at once, not with the draft. Drag the block onto another
circuit to move it. A meter that still counts a solar placed elsewhere gets a hint, with
*Replace with …* to go back to the real meter. Tap the block → *Remove placement* takes
only the mark away; the gross meter stays. A placed solar counts as held, so the hint
about returned energy no longer shows for it. Each solar can be placed at one circuit.
A solar that feeds in at the house connection (a roof solar at the main panel) goes onto
*Home*, or *Choose circuit…* → *At the house connection*: its block then leaves the free
sensors. Tapping a solar source shows where it feeds in, with *Remove placement*.
The menu way, ⋮ → *Solar feeds in here…*, works as before and places the solar too.

### The methods

How the gross value can be computed depends on what the circuit's meter counts, and only
the device tells that. The setup offers four methods:

| Method | Gross energy | For |
|---|---|---|
| **EM meter** | drawn − returned + solar | A meter that counts what the circuit draws and what it returns apart, like a Shelly Pro EM |
| **Plug or switch** | energy − 2 × returned + solar | A Shelly plug or switch whose *Energy* counts both directions |
| **Net meter** | meter + solar | A meter that counts backwards while the circuit feeds in |
| **From power** | integral of (circuit power + solar power) | Any circuit whose power sensor has a sign |

In plain words: an EM meter's *drawn* counts only what the circuit takes from the house,
so the returned energy is taken off and the solar added. A plug's *Energy* counts what
flows in **and** what flows back, so the returned energy is in it once too often and is
taken off twice. A net meter already counts down while the circuit feeds in, so only the
solar is added. *From power* adds the circuit's power and the solar's power and counts
that over time.

**When a method is offered:**

- *EM meter* and *Plug or switch* need a returned energy sensor on the meter's device (or
  its parent or child devices). The setup preselects one only when it surely belongs to
  the meter (its own channel, or the only one on its own device); otherwise you pick it.
- *EM*, *Plug* and *Net* are not offered when one of their meters starts again at 0 every
  day (by its statistics or your switch, see below), or has no energy unit that can be
  read.
- *Net meter* is not offered for a meter with the state class `total_increasing`: Home
  Assistant would read each of its falls as a reset and count the exported energy as
  consumption.
- *From power* needs a power sensor for the circuit and one for the solar; the circuit's
  must be enabled and in a power unit.

**Which method is suggested:** the one a known device rule gives, if it is offered. The
rules:

- an energy meter channel of a Shelly Gen2 or newer (Pro EM, Pro 3EM, …): *EM meter*;
- a Shelly plug or switch (Gen2 or newer) with a returned energy sensor of its own: *Plug
  or switch* for its *Energy*, *EM meter* for its *Energy consumed* (which counts only
  what it draws);
- a meter that went below 0 in the last 3 days: *Net meter*.

When no rule fits (or its method is not offered), *From power* is suggested if it is
offered; otherwise none is, and you choose. *From power* counts as verified only once the
circuit's power went below 0 in the last 3 days, so it is known to have a sign.

**Not verified** (German *nicht geprüft*): a method that is offered but not checked is
marked so, with the reason. It can still be set up – pick it only if you know your meter
counts this way. The reasons:

- your device has a rule, but you chose another method, or another returned sensor than
  the one the rule trusts;
- *EM* or *Plug* without an EM or plug rule for your device (another integration, a
  Shelly Gen1 or `pm1` device, or a meter whose only rule is *Net meter*): its counter may
  start again at 0 after a power cut;
- *Net meter*: the meter never went below 0 in the last 3 days;
- one of its meters has no statistics in the last days; say below whether it starts again
  at 0 every day;
- *From power*: the circuit never fed in during the last 3 days, so it is unclear whether
  its power has a sign.

**From power is an estimate.** Its gross meter is an integral of a power, so it is only as
exact as the power sensor and how often it reports. It starts at 0, has no history, and
counts nothing while its power has no value (that energy is lost, see
[Gaps in a gross meter](#gaps-in-a-gross-meter)). The other methods add up energy counters
and catch up after a gap.

### The setup

<details>
<summary><b>Step by step</b></summary>

1. **Solar:** pick the solar source; if there is only one, it is preselected.
2. **Method:** each of the four with its formula, one sentence and its status (suggested,
   not verified with the reason, or not offered with the reason).
3. **Sensors:** for *EM* and *Plug*, the returned energy sensor; where the device has an
   *Energy consumed* sensor, also which meter counts what the circuit draws. A disabled
   sensor is listed as disabled with *Open its settings*: enable it there, the setup never
   enables an entity for you.
4. **Meters and their statistics:** every energy meter the gross meter would read, with a
   small line of its hourly statistics of the last 3 days (the resets found are marked) and
   a sentence of what they show. Each has the switch *Starts again at 0 every day
   (periodic)*, preselected from the statistics; change it if you know better. It is fixed
   when that is certain (a utility meter with a cycle, a `last_reset` that changes). A
   meter without statistics in the last days gets two choices instead, *Starts again at 0
   every day* or *Keeps counting*; until you answer, the method stays not verified.
5. **Power:** the circuit's and the solar's power sensor and where they come from (saved,
   your draft, or found on the meter's device), and, when a gross power is built, the live
   check *Now: circuit … + solar … = …* with the switch *Turn the circuit's power around*
   (see [Live power](#live-power)).
6. **What is created:** one line per helper, with a name you can change: the device's name
   plus «gross» and «gross power», and the name of the solar's power sensor plus «(0 when
   offline)» and «energy».
7. **Meters above this circuit:** the meters around it that may miss the solar as well, each
   with a tick (see [The meters above the circuit](#the-meters-above-the-circuit)).

   *Set up* creates the helpers right away. The gross meter then takes the device's place in your
   draft – with its child devices and group, and the name you gave the device, if any –
   and gets the gross power as its power sensor when there is one.

When a check could not run (a busy recorder) the dialog offers *Try again*; when something
blocks the setup, it says what and offers the way on (set a power sensor, open a sensor's
settings, *Check again*). *Set up* stays disabled with the reason until it can be done.
</details>

**It works on your draft.** The setup plans on the settings with your unsaved changes, so a
device, a solar source or a power sensor that is only in the draft works too. A power
sensor your draft sets must be a power sensor (device class power, a unit like W or kW)
that nothing else in the energy dashboard uses and that is not a gross power of the setup;
otherwise the dialog names it and offers to pick another one. If the energy settings were
changed elsewhere meanwhile, the panel reloads them, keeps your draft and checks again.

**The setup stops** (and says why) when:

- the circuit's meter, its returned sensor or its power already holds the solar (a sum or
  template with the solar in it, at any level): a gross meter would count the solar twice;
- the solar has no power sensor and its own counter may start again at 0: set the
  solar's power sensor;
- the solar has no power sensor and its statistics do not show yet that its counter never
  starts again at 0 (it has to rise on two days): set the solar's power sensor, or wait a
  day or two;
- no method fits, for example a meter that starts again at 0 every day without the two
  power sensors that *From power* needs;
- a sensor it needs is disabled, or a meter whose value sets the start has none right now
  (*Check again* when it reports).

### The meters above the circuit

A meter only counts what passes through it. When a solar feeds into the *Shop panel* and
the shop uses its energy right there, the *Main panel* above it never sees that energy. So
with a gross meter for the shop alone, the shop seems to use more than the whole main
panel, and the main panel's untracked consumption goes below 0.

*Solar feeds in here…* therefore lists every meter above the circuit that is not made with
the solar, each with a tick, its value **now** and the **new** one. *Set up*
creates the gross meters of all ticked ones in one go – all or none – and puts each in its
old meter's place in your draft: one step to undo, and nothing changes until you save. The
old meters are not deleted; the gross meters read them.

**How it knows.** It looks at

- what the meter is made of, when it is a helper: a sum or template with the solar in it
  counts it and is not listed;
- what the meter is: some meters are known to count only what passes through them;
- its power over the last 3 days: it was below 0 for hours while the sun was shining, so it
  does not count the solar;
- the same 3 days compared with the devices below it: with sun it is short of just what
  the solar produces. The sun has to shine on two of these days.

| It says | Ticked | Meaning |
| --- | --- | --- |
| *Sure* | yes, unless it has never fed in (see below) | The meter misses the solar |
| *Probably right as it is* | no | With and without sun it shows what the devices below it use. It can look the same when something that is not in your tree, such as a car charger, uses up the solar's surplus: then tick it |
| *Not sure* | no | Too little sun, missing power values, or values that do not fit the devices; it says which, and you decide |

When only the comparison with its devices shows it, and the meter has not fed in during the
last year, it is sure but not ticked: once the solar produces more than is used, the
meter's power must go below 0. Most meters do that; then tick it. A
few only report how much flows, not in which direction; the new value would then be much
too high.

**What to check**

| Look at | It is right when | If not |
| --- | --- | --- |
| The **new** value, while the sun shines | It is what the devices below use, or somewhat more | Much lower, or about twice as high: leave the meter unticked |
| *Not sure* – the history of the meter's power on a sunny day | It falls when the sun comes out, or goes below 0: the meter does not count the solar, tick it | It stays at what the devices use: it counts the solar already, leave it unticked |
| After saving: the untracked consumption around noon | A small amount | Clearly below 0: a meter above still misses the solar, or a device is in the wrong place |

Without sun the two values are the same, so look at it during the day. A gross meter
calculated *From power* starts at 0 and has no history; the old meter keeps its own.

**An existing setup, or a meter you left unticked:** the meter gets a hint with *Set up a
gross meter…*, also when a circuit with a solar is moved below another meter later. If the
meter is right as it is, dismiss the hint; it comes back only for another solar or once it
is sure. After dark days a hint may wait for the sun. A circuit where the solar was only placed
(*My meter already counts the solar*) gets a hint too when its power shows that it does
not count it.

**Two solars in two circuits:** set up one after the other. The meter above both is listed
each time and then counts both.

### What it builds

The helpers are ordinary Home Assistant template and integral helpers under Settings →
Helpers. They keep working without Energy Flow Mapper, and they stay if you undo the
change in the draft. A gross meter's own helpers, its gross energy and gross power, can be
deleted there when you no longer need them. The solar's helpers, «… (0 when offline)» and
«… energy», are shared by every gross meter with that solar: keep them while another one
uses it.

- **The gross energy** (*EM*, *Plug*, *Net*): a template helper in kWh with the state class
  `total`, so Home Assistant books every change as it is and a small dip cancels out in
  the next hour. *From power*: an integral helper of the gross power.
- **The gross power:** a template helper in W, circuit power + solar power (see
  [Live power](#live-power)).
- **The solar term** (*EM*, *Plug*, *Net*): the solar's energy as the gross meter adds it.
  With a power sensor of the solar, it is an integral helper of a small template of the
  solar's power, «… (0 when offline)», which counts 0 while the inverter is offline at
  night, so the gross meter keeps a value all night. One pair is made per solar power
  sensor and reused by every later setup with that solar (as long as you have not changed
  them). Without a power sensor, the solar's own energy counter is read as it is, but only
  when its statistics show that it never starts again at 0.
- **Units** are converted when the template renders, with Home Assistant's own factors: an
  input in Wh, MWh or kW works, also when its unit changes later. While an input has no
  value or a unit that cannot be read, the template has no value.
- **The gross meter starts at 100 kWh or more** (*EM*, *Plug*, *Net*). A circuit that has
  returned more than it drew so far would start it below 0, and Home Assistant's energy
  settings flag a meter whose state is below 0 (*Entity has a negative state*). The
  template then adds a fixed number of kWh, a multiple of 100 kWh shown in the preview; it
  does not change what the meter counts.

**The solar's short dropouts.** While the solar's power is `unavailable` (a radio dropout,
an inverter that goes offline), the «(0 when offline)» template holds its last value for
about 10 minutes, then counts 0. An `unknown` state, and one restored after a restart of
Home Assistant, count as 0 at once. Every gross power reads the same held value. So a
dropout of a few minutes costs nothing; a longer one, and the time Home Assistant is not
running, still lose the solar's energy of that time in the gross meter (the solar term
counts nothing then; the circuit's meter goes on counting in the device). If Home
Assistant is down for longer during the day, an *EM*, *Plug* or *Net* gross meter can show
that hour below 0: the returned or net counter catches up, the solar term does not. The
totals are then short by the solar of that time.

**Without a solar power sensor** the gross meter reads the solar's counter as it is. If
that counter has no value while the inverter is offline at night, the gross meter has none
either – it pauses – until the inverter reports again in the morning. Nothing is lost: the
morning's first hour gets the night's consumption. The totals stay right, but in the
energy dashboard the night shows nothing, and when the inverter goes offline before
midnight, the evening's consumption moves to the next day.

### Live power

The gross power is what the gross meter shows *now*: circuit power + solar power. It is
built when the circuit and the solar have a power sensor whose unit can be read.

- **The power's sign:** the circuit's power must be negative while the circuit feeds in.
  The live check in the dialog shows circuit, solar and gross power now; if the gross
  power looks wrong, *Turn the circuit's power around* (for a sensor that is positive
  while feeding in). For a Huawei Solar power meter this is preselected. For *From power*
  the switch also changes what the gross meter counts.
- **EM, Plug and Net** build the gross power only when the circuit's power went below 0
  in the last 3 days, so it is known to have a sign. Otherwise there is no live power, the
  dialog says why, and the device's current power sensor is not kept, because it is net.
  The setup cannot add the gross power later: run on the gross meter, it stops, because
  the gross meter already holds the solar. If you want a live power, set the circuit up
  once it has fed in, or put the circuit's meter back with ⋮ → *Replace with …* and run
  the setup again then. That makes a new gross meter with a new history; the old one's
  statistics stay under its old entity.
- While the solar's power has no value and circuit + held solar would be below 0, the
  gross power has no value either: the true value is unknown, and *From power* counts
  nothing for that time instead of counting less than 0. Up to 20 W below 0 is the
  current transformer's noise at night (the inverter offline, the circuit reading −2 W):
  the gross power is then 0.

### Good to know

- **Shelly plug "Energy" counts both directions.** A plug or switch with a solar on it adds
  what flows back to its *Energy*; that is why *Plug or switch* takes the returned energy
  off twice. Its *Energy consumed* counts only what it draws and fits *EM meter*.
- **Shelly Gen1 counters start at 0 after a power cut**, and for `pm1` devices it is not
  known whether theirs keep counting. They get no rule and are marked not verified; a
  reset leaves a step in the gross meter (see
  [If an input was reset or replaced](#if-an-input-was-reset-or-replaced)).
- **Daily counters** – the daily energy of many micro inverters, utility meters with a
  cycle – cannot be used in a gross meter of energy counters. For a solar, use its power
  sensor; for the circuit, its lifetime meter or *From power*.
- **The power sign** matters for the live power and for *From power* (see
  [Live power](#live-power)). A sensor that shows only the size of the power (always ≥ 0)
  cannot be fixed by turning it around.
- **Helpers set up in YAML are not seen.** The setup reads what a template, sum (a sensor
  group or *Combine the state of several sensors*), integral, utility meter or derivative
  helper is made of from its config entry. Inside a helper from
  `configuration.yaml` it sees nothing, so it cannot tell whether such a meter already
  holds the solar. Check that yourself.
- **Don't delete the «… (0 when offline)» helper.** The solar term and every gross power
  read it. Without it the solar term stops counting the solar, and the gross power has no
  value while the solar reports a number; while it does not, it shows the circuit alone
  (or no value while the circuit feeds in) – so *From power* loses the daytime. If you did, build each gross meter of that solar
  again: ⋮ → *Replace with …* the circuit's meter, then *Solar feeds in here…*. The old
  «… energy» integral then counts nothing any more; delete it once no gross meter reads
  it.
- **A small negative hour** can show when a meter reports only every few minutes: the
  hour ends before its last report, so the gross meter is a little short, and the next
  hour is a little more. Together they are right, and because the hints compare two-hour
  windows, such a dip does not raise one.
- **The setup's integrals update every minute** (the solar term and *From power*), so a
  gross meter is at most about a minute behind at an hour's end, even while a power
  stays constant. Each of them writes at least one state a minute to the recorder.
- A gross meter is an ordinary meter: it can be a member of a sum meter (see below), and
  its helpers are ordinary helpers under Settings → Helpers. A solar term you changed by
  hand is no longer reused by the setup.

### Sum meters and solar

*Create sum meter* never builds a gross meter: a sum with a solar member (or a member that
is part of a solar, such as one of its inverters) is not created, and the dialog offers
*Solar feeds in here…* for the devices in the sum instead.
The setup's own gross meters can be summed like any meter. A member that holds a solar in
another way is refused unless you mark it: *… is already a gross meter (consumption with
solar) – sum anyway*. Members with different state classes are not summed either – a
gross or net meter (`total`) with meters that only rise (`total_increasing`) – because
Home Assistant would not take the sum as a meter; keep such devices separate in the tree.
Members that start again at 0 now and then are refused too, and a solar that changed only
in your draft must be saved first.

### Hints that lead to the setup

They show only while a solar source exists:

- *… feeds in at …, below this meter:* the meter misses a solar placed at a circuit below
  it, or it is not sure; see [The meters above the circuit](#the-meters-above-the-circuit).
- *Its device also counts returned energy:* the circuit's meter has a returned energy
  sensor on its device. It shows when that sensor is enabled and counted energy lately
  (at least 0.01 kWh in the last 3 days), or when it is disabled, the circuit has child
  devices and its power went below 0 in the last 3 days (it fed energy back; without a
  power sensor there is no such hint). Sensors already used in the energy settings never
  count. It does not show at all once every solar is counted by a device's meter already:
  a gross meter of the setup, or one of your own that adds the solar (such as a template
  *circuit + solar*). A device whose meter is the solar itself does not count.
- *Children use more than their circuit:* the plausibility warning adds that a solar may
  feed into this circuit and offers the setup.

### Hints about a gross meter

Once a gross meter of the setup is a device, the panel watches its statistics (it only
reads them) and shows a hint at its block when something looks wrong. *Dismiss* hides such
a hint for that one hour or day only; a new event shows again. A hint links to the part
below that fits.

#### If a gross meter falls or jumps

The hint compares each hour of the last 7 days: how much the gross meter counted, and how
much its gross power gave in that hour (while the device still uses that gross power as
its power sensor). It shows when they differ by more than 0.5 kWh or 30 % of what the
gross power gave, whichever is larger, and the two-hour windows around the hour show the
same. A gross meter that falls by more than 0.5 kWh counts as off even when its gross
power went down too. Without the gross power only such falls are watched, and only when
the next hour does not make them up. Hours around a time of 10 minutes or more when Home
Assistant was not running are left out, unless one of the gross meter's meters fell then.

What the hint says, and what to do:

- **The solar's helper counted less than the solar:** the solar's power had no value
  (unknown, or unavailable for more than about 10 minutes), or Home Assistant was not
  running. That solar energy is missing from the gross meter; there is nothing to fix.
- **EM, Plug or Net, the meter did not go down in that hour:** it adds up energy
  counters, so it is probably right; its gross power is what differs.
  - If the gross power shows the wrong sign, set the device's power sensor to *None*
    (⋮ → *Power sensor …* → *None*) and save: the meter keeps counting, only its live
    value goes, and the hint goes away. Do not edit the gross power template by hand: it
    reads the circuit's power twice (in the sum and in a check), and turning only one
    around makes it wrong.
  - If the meter stood still for a while and then caught up, the step is a one-off; the
    hint leaves by itself after 7 days.
- **EM, Plug or Net, the meter went down in that hour:** a gross consumption meter must
  not go below 0. Either something other than the solar feeds into the circuit (a battery,
  a second inverter), or the inputs are mixed up (drawn and returned swapped, or a net
  meter that counts the other way). Build the gross meter again with the right method: ⋮ →
  *Replace with …* the circuit's meter, then ⋮ → *Solar feeds in here…*. A gross meter
  cannot count a battery that feeds in: then put the circuit's own meter back with ⋮ →
  *Replace with …*; the gross meter's own helpers (its gross energy and gross power) stay
  under Settings → Helpers and can be deleted there; keep «… (0 when offline)» and
  «… energy» while another gross meter uses that solar.
- **From power, its gross power went below 0:** the meter counts its gross power, so if
  the circuit's power has the wrong sign, the meter counts wrong too. Build it again as
  above with *Turn the circuit's power around*. A battery that feeds in has no fix.
- **No clear cause:** the statistics do not show why.

#### If an input was reset or replaced

When one of the gross meter's meters fell to less than half in that hour, it was probably
reset (a Shelly Gen1 after a power cut) or replaced by a new device. The gross meter has
the state class `total`, so it keeps that step for good. A net meter also goes down while
the circuit exports, but rarely to less than half.

To take the step out of the statistics:

1. Open Developer tools → Statistics and find the **gross meter** (not the input).
2. Click the adjust icon at the end of its row.
3. Set the start time to the hour from the hint. Within the recorder's short-term
   retention (10 days by default) 5-minute rows are listed; older ones are hourly.
4. Click the row with the big change and enter the value it should have had: about what
   the meter usually counts in that time (for a 5-minute row, in 5 minutes), or 0.
5. Click *Adjust*.

This changes only the recorded statistics, and only another adjustment undoes it. Reload
the panel after about 5 minutes: the hint is then gone. An input replaced by a device with
a new entity ID leaves the template without a value: build the gross meter again (⋮ →
*Replace with …* the new meter, then *Solar feeds in here…*).

#### Gaps in a gross meter

A template has no value while one of its inputs has none. The hint shows when the gross
meter had no value for more than 1 hour in the last day, and names a sensor that had no
value either, if there is one; check that sensor. For *From power* it watches the gross
power: the meter keeps its value but cannot count while the power is missing.

- *EM*, *Plug*, *Net*: when the value comes back, the meter catches up; nothing is lost,
  only booked later.
- *From power*: the energy of the gap is lost.
- The time Home Assistant was not running does not count as a gap, and neither does the
  night pause of a gross meter on the solar's own counter.

#### Solar term differs

Each day the panel compares the solar's helper (the integral of «… (0 when offline)») with
the solar's own energy statistic over the last full day. The hint shows at the solar
source when they differ by more than 0.5 kWh or 15 %, whichever is larger.

- **Less than the solar:** the solar's power had no value (unknown, or unavailable for
  more than about 10 minutes), or Home Assistant was not running; the gross meters that use
  the helper miss that energy. Nothing to fix; if it happens often, check the solar's
  power sensor (*Show sensor*).
- **More than the solar:** the solar's power may keep a number while nothing is produced
  (a value stuck overnight), it may measure something else (the DC or battery side), or
  the solar's own counter booked part of the day late, across midnight. Check the power
  sensor the helper counts (*Show sensor*, or *Open helper settings*).

## Screenshots

| | |
|---|---|
| ![30 days with untracked consumption and a plausibility warning](https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/period.png) | ![The list of changes shown before saving](https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/save.png) |
| *30 days:* energy per device, untracked consumption, and a warning | *Saving:* every change is listed before anything is written |
| ![The list of backups with export and restore buttons](https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/backups.png) | ![The water tab over 30 days in litres and m³](https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/water-dark.png) |
| *Backups:* restore, export or import | *Water, 30 days:* litres and m³ per device |
| ![The Create sum meter dialog opened from the Basement group, listing Heat pump and Backup heater](https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/sum-meter.png) | ![The Gas tab with the gas meter and 48.6 m³ in the last 30 days](https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/gas.png) |
| *Sum meter:* turn a group into a real meter | *Gas:* gas meters in their own tab |

<p align="center">
  <img alt="Two dashboard cards: the energy flow with a collapsed and an expanded group, and a card that shows only the Main floor group" src="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/card-groups.png">
</p>
<p align="center"><sub><i>Dashboard card:</i> groups fold and unfold; <code>root: group:&lt;id&gt;</code> shows just one group.</sub></p>

<p align="center">
  <img alt="The panel on a phone, dark theme" src="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/phone-dark.png" width="260">
  <img alt="The panel on a phone, light theme, 7 days" src="https://raw.githubusercontent.com/Skylolerr/ha-energy-flow-mapper/main/docs/images/phone-light.png" width="260">
</p>

<p align="center"><sub>The screenshots show a demo household.</sub></p>

## Backups

- **When:** before every save, restore and import, Energy Flow Mapper backs up the
  previous content of the energy settings it changes (sources, devices and/or water
  devices) and of the groups when they change, with the time, the user and a short
  summary.
- **Where:** in `/config/.storage/energy_flow_mapper.backups`, next to Home Assistant's own
  energy settings (`/config/.storage/energy`). Both are part of every **Home Assistant
  backup**, so to keep them off the device, use a Home Assistant backup location such as a
  network share or the cloud.
- **How many:** the last 20 by default; set 5 to 100 in the [options](#options).
- **Restore:** *Undo last save* restores the newest backup, *Backups* → *Restore* any of
  them, groups included. The current settings are backed up first.
- **Export:** *Backups* → *Export current settings* downloads the energy sources,
  devices, water devices, gas devices (Home Assistant 2026.12 or newer) and groups as a
  JSON file; *Export* next to a backup downloads that backup. Keep it wherever you like.
- **Import:** *Backups* → *Import from file …* reads such a file, checks it like a draft
  (including what Home Assistant itself would reject) and shows the list of changes
  before anything is written. Only files exported by Energy Flow Mapper are accepted;
  files from 0.2.0 (without water devices) leave the water devices as they are, files
  from before 0.9.0 (without groups) leave the groups as they are, and files without gas
  devices or gas groups (before 0.12.0, or from Home Assistant before 2026.12) leave those
  as they are.
- **Removal:** the backups and the groups are deleted with the integration; exported
  files stay.

<details>
<summary><b>How it works</b></summary>

- The energy dashboard configuration of Home Assistant stays the single source of truth.
  Energy Flow Mapper reads it fresh, writes it through the same checks as the energy
  settings page and always sends complete lists, so unrelated settings are kept.
- Backups are stored in `.storage/energy_flow_mapper.backups` (see [Backups](#backups)),
  the list of helpers created by the panel in `.storage/energy_flow_mapper.helpers` and
  what *Solar feeds in here…* made each one for in
  `.storage/energy_flow_mapper.helper_records`, your groups in
  `.storage/energy_flow_mapper.groups`, ignored suggestions and dismissed hints in
  `.storage/energy_flow_mapper.suggestions`.
- The integration has no entities and no devices.
- The card is served with the panel. Its small loader is added to every frontend page;
  the card itself only loads when a dashboard shows it. Its one command only reads the
  device tree, names and consumption, never prices, and is the only command that users
  who are not admins may use.
</details>

<details>
<summary><b>Known limitations</b></summary>

- A device can be included in **one** other device only (a Home Assistant rule).
- Groups are shown by Energy Flow Mapper only; Home Assistant's energy dashboard sees a
  sum meter as a normal device. Everything in a group has the same parent, and there are
  no groups in the Gas tab.
- A member meter that resets to 0 makes a sum meter drop, as with Home Assistant's own
  sensor groups; the energy dashboard may count that as a reset. The sum dialog refuses
  members that start again at 0 now and then, and a hint warns about such a sum made
  elsewhere; a meter that resets only after a power cut or a replacement cannot be told
  in advance.
- *Solar feeds in here…* adds one solar source to one circuit. For a battery or a second
  inverter in the same circuit, build the template helper yourself.
- What a helper set up in YAML is made of is not seen: such a meter is not checked for a
  solar it already holds, for meters it contains, or for counting twice.
- A group used as the card's start point (`root: group:<id>`) opens expanded.
- Prices, costs and solar forecasts are edited in the energy settings of Home Assistant,
  not in the panel.
- Before Home Assistant 2026.12 there are no gas devices, so the *Gas* tab has gas
  meters only and the dashboard card shows no gas. Gas meters that measure energy (kWh)
  instead of volume are not offered as free gas meters; assign them in the energy
  settings of Home Assistant (as a gas device, they are accepted).
- A battery measured per direction (Home Assistant 2026.12) is shown, but not changed in
  the panel yet: assign its meters and power sensors in the energy settings.
- A sum meter of gas devices adds up gas meters (m³, ft³, …); gas meters that count kWh
  cannot be summed. Where a gas meter in m³ and one in kWh meet in the tree, there is no
  untracked value: a volume minus an energy means nothing.
- "Create meter" needs a flow in litres, m³, ft³ or gallons per time unit (gas: no
  gallons); mL/s has no matching water unit.
- An external statistic in m³ is offered as free water meter and as free gas meter; you
  decide what it measures.
- Dragging works with a mouse and with a long press on phones; the ⋮ menu offers the
  same actions.
</details>

<details>
<summary><b>Troubleshooting</b></summary>

- **Repair issue "does not support this Home Assistant release":** the energy settings of
  your Home Assistant release do not match what Energy Flow Mapper expects. To protect
  your settings the editor is disabled. Update Energy Flow Mapper or open an issue.
- **Something looks wrong after saving:** use *Undo last save* or restore a backup.
- **The card shows "Custom element doesn't exist" or an old version** right after
  installing or updating: reload the page. The browser keeps the Home Assistant page
  cached, and the card's loader is part of it.
- **Report a problem:** open an [issue](https://github.com/Skylolerr/ha-energy-flow-mapper/issues)
  with the diagnostics (Settings → Devices & services → Energy Flow Mapper → ⋮ →
  Download diagnostics; it contains counts only, no entity names) and the log entries for
  `energy_flow_mapper`.
</details>

<details>
<summary><b>Removal</b></summary>

Settings → Devices & services → Energy Flow Mapper → ⋮ → **Delete**, then remove it in
HACS. Your energy settings stay as they are, and helpers created by the panel stay too
(delete them under Settings → Helpers if you no longer need them). The backups are
deleted with the integration.
</details>

## Translations

English and German are maintained by the author; French and Italian are new – community
review is welcome.

Missing your language? Open an
[issue](https://github.com/Skylolerr/ha-energy-flow-mapper/issues) and it will gladly be
added. Translations and corrections from users are very welcome, as an issue or a pull
request. The texts are in two places:

- `custom_components/energy_flow_mapper/translations/<language>.json` (setup, options and
  messages; English base: `en.json`)
- `panel/src/translations/<language>.ts` (the panel and the card; English base: `en.ts`)

Copy the English file, translate the texts and keep the keys and `{placeholders}` as they
are. You do not need to build anything; registering the new language is done when it is
merged.

## Support

Energy Flow Mapper is free and open source. If it saves you time, you can
[buy me a coffee](https://buymeacoffee.com/skylolerr) – thank you! A star on GitHub, a
bug report or a translation helps just as much.

<a href="https://buymeacoffee.com/skylolerr"><img alt="Buy me a coffee" src="https://img.shields.io/badge/Buy%20me%20a%20coffee-FFDD00?logo=buymeacoffee&logoColor=000000"></a>

More of my Home Assistant projects: [skylolerr.com](https://skylolerr.com)

## How it is made

Energy Flow Mapper is developed with the help of an AI assistant (Claude Code). I decide
what gets built, and every change has to pass the automated tests.

## License

MIT © Skylolerr – see [LICENSE](LICENSE). Changes are listed in the
[changelog](CHANGELOG.md).
