# Architecture

How the code of Energy Flow Mapper is split up: which module does what, and the rules that
keep the energy settings safe. The user-facing behaviour is described in the README.

## Backend (`custom_components/energy_flow_mapper/`)

| Module | Job |
|---|---|
| `__init__.py` | Set up and unload the config entry, register panel, card and WebSocket commands |
| `models.py` | Typed runtime data (`ConfigEntry.runtime_data`, never `hass.data`): the stores, the write lock, the card's validation cache and the safety net's `watch_cache` |
| `const.py` | Domain, store keys and versions, limits |
| `energy_access.py` | **The only module that touches HA's `energy` internals** (`async_get_manager`, `manager.data`, `manager.async_update`) and the feature checks for them |
| `energy_format.py` | Pure translation between our format of the energy preferences and the one HA stores from 2027.1 on (`sources`/`devices` tagged with a `resource`); used by `energy_access.py` only |
| `hierarchy.py` | Pure tree logic: build, validate, move, untracked consumption, plausibility, counted twice, error comparison. No HA imports needed to test it |
| `groups.py` | Pure logic of the device groups |
| `candidates.py` | Describe statistics (name, unit, device, power sensor, helper type) and find free sensors; `contained_in` names the meter of the settings that already holds a free sensor |
| `meter_inputs.py` | What a meter holds: the inputs of template, group, `min_max` (Combine), integral, utility-meter and derivative helpers (from their config entries; YAML helpers are not seen), followed `MAX_DEPTH` (5) levels deep, with the subtracted ones and whether the signs are known (unknown for a sign turned by a factor, `x * -1`, or by a minus inside a subtracted bracket, `a - (b - c)`); `states.<domain>['<id>']` reads as `states['<entity>']`. `direct_inputs` (one level), `meter_inputs` (all levels), `counted_inputs` (plus sign only, for `counted_twice`); feeds `contained_in`, `SolarHolds`, the safety net and the setup's "solar already in the meter" |
| `device_rules.py` | Known-device rules of the solar setup (registry only, no state needed): `classify_meter` (Shelly RPC `em`/`em1`/`emdata`/`em1data` → EM; a Shelly `switch` with a returned sensor of its own: "Energy" → Plug, "Energy consumed" → EM; a meter that went below 0 → Net), the device family (own device, parent, children, disabled entities included), `drawn_candidates`, `returned_candidates` and `preselect_returned` (only a returned sensor of the meter's own channel, or the only one on its own device), `paired_power` (own device only, by a channel key per integration: Shelly, IoTaWatt, Emporia, Envoy, OpenDTU/AhoyDTU, Zigbee2MQTT), `default_inverted` (Huawei Solar's meter power) |
| `energy_stats.py` | Energy per statistic in a period, from the recorder |
| `daily_reset.py` | Recognise meters that reset periodically for `get` and the hints (the rule of `stats_probe.py`, utility meters with a cycle) |
| `stats_probe.py` | What the statistics show (`async_probe` → `StatsEvidence`): periodic counters (`periodic_from_series`: a fall to less than half the distance from 0 on 2 local days or more; with the meter's own power a fall its power explains is no reset; certain for a utility meter with a cycle or a changing `last_reset`), power sign (`went_negative`), the hourly sparkline. Reads 5-minute statistics first, hourly where they do not cover the window, in kWh and W, with one timeout. `async_read` runs several `Query`s and `read_downtimes` in one recorder executor job and returns a `Reading`, kept in a `ReadingCache` for 5 minutes |
| `hints.py` | Hints of the panel, returned by `get`: returned energy of a circuit that fed in or counted it while a solar no device meter holds exists, daily meters in a sum, power sensors the HA device has (electricity: of the meter's own channel), and the safety net of the setup's gross meters (`async_watch`) |
| `backups.py` | Backup store, written before every change of the energy preferences |
| `group_store.py`, `created_helpers.py`, `suggestions.py` | Own stores: groups; helpers the panel created, with a record of what the solar setup made each one for; ignored suggestions and dismissed hints |
| `_flow.py` | `async_run_helper_flow`: the one place that drives a helper's config flow (and options flow). Refused input and lost flows end in the caller's error, no flow is left open; once the entry exists, any failure or a cancel removes it again (shielded). `async_change_helper_options` changes an existing helper, `helper_options` reads its options without form sections |
| `integral.py` | Create integral helpers ("Create meter"; the setup's solar term and From power). `INTEGRAL_OPTIONS`: left Riemann sum, 3 decimals, `unit_prefix` `k` only for a source in W or without a unit, `max_sub_interval` 5 min; `GROSS_INTEGRAL_OPTIONS` the same with 1 min |
| `template_meter.py` | Create template sensor helpers: energy in kWh with `state_class: total`, power in W with `measurement`; rewrite one through its options flow (`async_update_template`, also switching it off) |
| `untracked_meter.py` | Rest devices (a device's or Home's untracked consumption as a child device), see [Rest devices](#rest-devices): templates, create, add power, delete, recreate and `async_sync`; the terms come from `hierarchy.rest_inputs` |
| `sum_meter.py` | "Create sum meter": member checks (`check_sum_members`: device class, one meter state class), `SolarHolds` and `check_no_solar`, `check_no_rest` (no rest helper as member), `async_create_sums` (meter sum and rate sum; a failure or cancel removes every sum of the request) |
| `solar_setup.py` | The guided setup "Solar feeds in here", see [The solar setup](#the-solar-setup) |
| `solar_above.py` | The meters above a solar's circuit: whether each counts the solar (`async_judge`, pure rule `judge`), their rows in the preview (`async_rows`) and creating all gross meters or none (`async_create_all`), see [The meters above](#the-meters-above) |
| `transfer.py` | Export and import of the energy settings as a file |
| `websocket.py` | All WebSocket commands (admin only, except the read-only card command), see [WebSocket commands](#websocket-commands) |
| `frontend.py` | Serve the bundles, register the panel, load the card |
| `config_flow.py`, `diagnostics.py` | Config flow / options, diagnostics download |

### Stores

All in `.storage/`, each with its own version:

- `energy_flow_mapper.backups` (`STORAGE_VERSION` 1 / `STORAGE_MINOR_VERSION` 2)
- `energy_flow_mapper.helpers` (`HELPERS_STORAGE_VERSION` 1 /
  `HELPERS_STORAGE_MINOR_VERSION` 3): `entries`, the config entry IDs of the helpers the
  panel created.
- `energy_flow_mapper.helper_records` (`HELPER_RECORDS_STORAGE_VERSION` 1 /
  `HELPER_RECORDS_STORAGE_MINOR_VERSION` 2): `removed_rests` (from 1.2: what brings a
  rest device back that was removed from the energy settings, one item per `stat`;
  older releases ignore it) and `records`, entry ID → what the solar setup made the
  helper for:
  - `{kind: "solar_power", power}`: the held template of the solar power sensor `power`;
  - `{kind: "solar_energy", power, template}`: the solar term, the integral of the held
    template whose entry ID is `template`;
  - `{kind: "gross_power", stat, method}`: the gross power of the device `stat`;
  - `{kind: "gross_energy", stat, method, power}`: the gross meter; `power` is the entry ID
    of its gross power, or None.

  The setup reuses solar terms by their records, the safety net and `SolarHolds` find the
  gross meters by them. Both files belong to `CreatedHelpers` and are written atomically
  (`atomic_writes=True`). A save writes the records file first, then the helpers file;
  removing the integration deletes both, the helpers file first, like the other stores
  (unloading keeps them). Records of IDs that are not in `entries` are dropped in memory
  on load, and from the file at the next save of the records. Records of helpers the user deleted in Home Assistant are kept: every consumer
  reaches a record only through an existing config entry (an entity's, or one the record
  names), and entry IDs are never reused, so such a record does nothing
  (`test_records_of_removed_helpers_do_nothing`). The records have their own file because
  0.10.x saves the helpers file with `entries` only. In 1.2 they were in the helpers file:
  on load, records still there move once to the records file (which wins where both have
  one), and only then is the helpers file saved without them. 1.1 files have no records.
- `energy_flow_mapper.groups` (`GROUPS_STORAGE_VERSION` 1)
- `energy_flow_mapper.solar_places` (`SOLAR_PLACES_STORAGE_VERSION` 1, `solar_places.py`,
  atomic): `places`, solar statistic → the device meter it feeds into (the solar block).
  Written at once by `place_solar` (refused, `solar_place_refused`, for the solar itself or
  a meter made only of a solar) and by `create_solar_setup` (its gross meter; opened from
  the menu, a place at a circuit below the set-up device stays, opened from the block with
  `place: true` it moves), not with the draft; one place per solar. Another solar placed at
  a meter that a gross meter replaces follows it (`hierarchy.follow_places`, mirrored in
  `draft.ts`; `stands_in` is kept in memory): in the draft at once, in the file with the
  save, so an undo brings it back. Never pruned: the panel and the card ignore a place whose
  solar is no source or whose meter is no device. Damaged entries are left out on load. Not
  part of backups, export or import.
- `energy_flow_mapper.suggestions` (`SUGGESTIONS_STORAGE_VERSION` 1 /
  `SUGGESTIONS_STORAGE_MINOR_VERSION` 3): ignored suggestions and dismissed hints
  (code, kind, stat, optional source role; a safety-net hint also its event, `hour` or
  `day` (`suggestions.EVENT_KEYS`), and hides only that event). The migration from 1.1
  keeps the ignored suggestions and adds an empty list of dismissed hints; the one from
  1.2 drops every safety-net dismissal (in 1.2 they had no event). A safety-net dismissal
  without its event is never stored. Entries of meters no longer in the settings, and
  dismissed events older than the 7-day watch window (`EVENT_DAYS`), are dropped on the
  next write. `clear_suggestions` clears both. Not part of backups, export or import.

Any change of a store format bumps its version and adds a migration, with a test.

**Older releases.** Only minor versions grew. HA's `Store` loads a file with the same major
and another minor version even without a migration for it (the base
`_async_migrate_func` raises `NotImplementedError`, and with an equal major version the data
is kept as it is) and saves it again under its own version. So 0.10.x (helpers and
suggestions 1.1) loads the 1.3 files; the first save of its own then keeps only what it
knows (`entries`, `ignored`). It never opens the records file, so only the dismissed hints
are lost. `test_store_1_3_loads_in_older_releases` loads the suggestions file with a plain
version-1 `Store`; `test_records_survive_a_downgrade_to_0_10` and
`test_setup_records_survive_a_downgrade_to_0_10` save the helpers file as 0.10.x does.

### Writing the energy preferences

HA's energy preferences are the source of truth. A write always:

1. stores a backup of the current preferences,
2. builds the new value from a fresh deep copy,
3. sends the **complete** list of every changed key (`energy_sources`, `device_consumption`, …),
4. passes unknown fields through unchanged.

Saving is refused only for errors that the change *adds*. Errors that were already in the
saved settings are kept and listed apart in the check dialog (`new_errors` / `issue_dicts`
in `hierarchy.py`, weighted with a counter so "one more of the same" still counts as new).

### Draft changes

The panel collects changes in a draft. `hierarchy.apply_changes` (mirrored in `draft.ts`)
knows `add`, `move`, `rename`, `set_rate` (a device's power or flow sensor; `null` clears
it), `remove`, `assign_source`, `unassign_source`, `set_source_rate` and
`use_as_home_meter`; `groups.apply_all` applies them in order together with the group
changes. `set_source_rate` is addressed by role like `unassign_source`. Grid and battery
take exactly one `power_config` shape (`stat_rate`, `stat_rate_inverted`, or
`stat_rate_from` + `stat_rate_to`) and HA derives `stat_rate` on save; clearing removes
both. Until saved, the panel computes the live value of an inverted or two-sensor config
itself.

*Replace with …* has no change of its own: `replaceChanges` in `draft.ts` composes add,
set group, a move of each child and remove into one undo step (the panel adds the moves
of groups below the old meter). *Create sum meter* and *Solar feeds in here…* use it
after their helpers exist.

### Helpers created at once

`create_integral`, `create_sum_meter`, `create_solar_setup`, `create_rest_device` and
`add_rest_power` create HA helpers right
away (not on save), through `_flow.async_run_helper_flow`, and record them in the helpers
store; the panel then changes the draft. When a later helper of the same request fails,
or the request is cancelled, the ones created before are removed and forgotten again,
shielded from a further cancel; a helper that cannot be removed is logged and stays
recorded, the others still go.

### Rest devices

A rest device is an electricity device whose meter is our template helper: the parent's
meter minus its other children (for Home: the home consumption minus the top-level
devices). Records in the records file: `{kind: "rest_energy", stat, entity_id, offset,
inputs, held, pending, saved, created, removed_power, …}` and `{kind: "rest_power", stat,
entity_id, inputs, gaps, saved, created, …}`, `stat` being the energy entity of the rest device.
`saved` marks a helper a saved setting used (as the device, as its `stat_rate`), `created`
(UTC, ISO) when it was made, `removed_power` (`{name, entity_id}`) the power helper a write
deleted. All optional fields, no store version change. Which parent it belongs to is never
stored: it is its `included_in_stat` in the settings. Rest devices enter and leave the
settings only through the draft and the normal save. Every sync, `rest_status`,
`rest_parents` and `rest_entities()` first give the records the entity IDs the registry has
now (`CreatedHelpers.async_refresh_rests`, by config entry): HA does not follow a rename in
`device_consumption`, so the user fixes the settings and the formulas follow.

- **`async_sync`** brings the helpers in line with given settings and never writes them.
  The energy is a difference of lifetime counters, so a new formula gets an `offset` that
  keeps the state where it was; while an input has no number the helper is switched off
  and waits (`runtime.rest_waits`). Only one rest counts per parent
  (`hierarchy.counting_rests`). A rest it sees in the settings gets `saved: true` in its
  energy record (an older record without it counts as saved while a backup names it).
  Remembered ones in `removed_rests` that no setting and no backup names are dropped.
- **Children without a value** (`hierarchy.rest_child_stats`; never the parent's meter or a
  source of Home). Power: they count as 0 in the template (`gaps: true`; a power record
  without it is from 0.14.0 and is written again once). Energy: `_async_bridge_gaps`
  writes the last count into the formula (`held: {stat: kWh}`) after `GAP_GRACE` and takes
  it out as soon as the child is back. While held, the template reads `max(live, held)`
  once there is a number. The last count is the one seen right before the gap
  (`runtime.rest_gaps`, in memory), else the last recorded one; at the first sync after a
  start every child is compared with it (not with one much older than the rest's own
  statistics). A child that seems to have started again (`_restarted`: below its last count,
  a `total` only with nearly nothing left, as it may count down; also after a gap too short
  to be held) is held for `GAP_GRACE` more: some integrations report 0 for a moment. Only
  then it counts as started again: the offset takes up the difference, and
  `resets` ({stat: time}) keeps older statistics from being used for it again. One the
  formula never counted live (`held_new`: missing at the create, or new or switched off at
  a rebase) makes no step when it is back. `_async_counts` works all this out once, for
  both ways to write the formula (`_async_bridge_gaps`: same terms; `_async_rebase`: new
  terms or helper switched off). `_ChildWatch` (in `runtime.rest_waits`) starts these
  syncs and listens until the next watch takes over. A last count nobody knows is looked
  up again after `RETRY`, and so is a rest whose sync failed (`runtime.rest_retries`). A
  new formula and a create hold missing children at once.
- **With `delete`** (save, restore, import, `retry_rest_sync`; inside the write lock) a
  rest gone from the settings has its helpers deleted and is remembered in
  `removed_rests` only if this write removed it (it is in `before`, the settings the
  write started from, and not in `written`, what the write sent; a retry passes
  neither), it was never saved and is older than a day (made for a draft that was
  discarded; a younger one may belong to another browser's draft and is listed in
  `unsaved`, no hint) or its removal was begun and failed. One removed outside the panel
  earlier keeps its helpers and stays in `removed_outside` for the panel's hint
  (`delete_rest_helpers`). A power helper that is not the device's `stat_rate` is
  deleted only if this write moved `stat_rate` away from it (or it was never saved and
  is old); else it is switched off and `rest_status` marks it `power_unused` for the
  hint (`delete_rest_helpers` with `power`). A deleted power helper is remembered in
  `removed_power` and made again with its entity ID once `stat_rate` names it again. A
  remembered rest back in the settings is recreated with the same entity IDs; while
  another entity has that ID nothing is made and `rest_status` shows the problem
  `id_taken` (`runtime.rest_taken`). A failure never undoes the write; the result's
  `rest_failed` names the devices.
- **Without `delete`** (setup, waits and the energy update listener, `async_resync`)
  nothing is deleted. `energy_access.async_listen_updates` registers the listener at setup;
  HA awaits it inside its own update and offers no way to remove it, so it only schedules
  a task and does nothing once that load of the entry is over.
- **Panel** (`rest.ts`): `restAuto` adds the removal of a rest device that lost its purpose,
  or of its power, to a save; the confirmation lists them.

### The solar setup

`solar_setup.py`. `async_plan(hass, prefs, helpers, Choices, saved)` returns a `Plan`
without creating anything; `async_create(hass, helpers, plan, names, offset)` creates its
helpers. The setup never writes the energy settings.

- **Settings:** `prefs` are the saved settings, or the draft's (the panel's `base_hash` +
  `changes` applied, `conflict` when the settings changed meanwhile) with the saved ones
  beside them. A power of the device or the solar that differs from the saved one comes
  from the draft and must be a power sensor (`_rate_sensor`; an entity without a state
  falls back to its registry entry), used nowhere else and none of the setup's gross
  helpers; otherwise `not_offered` with `power` (`circuit` / `solar`) and `why` (`used`,
  `not_power`, `ours`) as placeholders. A device or solar that never had a power gets
  `paired_power`; a power the draft removed stays removed.
- **Methods** (`device_rules.Method`): EM, Plug, Net (energy counters) and From power.
  Each gets a `MethodStatus` (`offered`, `verified`, `reason`): verified by the device rule
  (`device_rules.RULE_*` as the reason) with the returned sensor the rule trusts and
  inputs that have statistics, or for From power by a circuit power that went below 0;
  otherwise a `Reason` (`unverified_*`, the panel's "not verified"), or not offered
  (`no_returned_sensor`, `daily_input`, `unsupported_input`, `net_needs_signed_meter` for
  a `total_increasing` net meter, `no_power`, `unusable_power`). Suggested: the rule's
  method, else From power, else None. The inputs' history comes from one
  `stats_probe.async_probe` (3 days, the meters with their own powers); `Choices.periodic`
  is the user's daily switch per input, which a certain signal overrides.
- **Templates** read each input with Home Assistant's own unit factors (`KWH`, `WATTS`, from
  its converters) at render time and are `none` while a needed input has no number or an
  unknown unit. Gross energy: `gross_energy_template` (EM drawn − returned + solar, Plug
  energy − 2 × returned + solar, Net meter + solar, plus the offset), kWh, `total`. From
  power: an integral (`GROSS_INTEGRAL_OPTIONS`) of the gross power.
- **Held solar power** (`solar_power_template`, record `solar_power`): the solar power in
  W; while it is exactly `unavailable` and not `restored`, its own last value for
  `SOLAR_HOLD_SECONDS` (600; `now()` renders it every minute, so 10 to 11 minutes), then 0;
  `unknown`, a restored state or no own value yet give 0 at once; a number in an unknown
  unit gives `none`. The solar's `last_changed` is read as `states.<domain>['<id>']` (an
  object ID may start with a digit) and compared with `now() - timedelta(...)`, never
  subtracted, so `meter_inputs` sees no minus on the solar. One per solar power, reused
  (`_reusable_solar`) when it is exactly as the setup builds it now.
- **Solar term** (`SolarTerm`, EM/Plug/Net): `integral` of the held template (record
  `solar_energy`, reused with it), or `counter`, the solar's own energy statistic, only
  without a solar power and when the evidence shows a lifetime counter (rises on
  `MIN_DAYS` local days, no reset signal, no drop); else the plan is blocked
  (`solar_needs_power` / `solar_needs_data`).
- **Gross power** (`gross_power_template`, record `gross_power`): circuit (× −1 with
  `invert`) + held solar. `none` when the raw solar has no number and the sum is below
  −`GROSS_NOISE_W` (20 W): the true value is unknown, and From power must not fall; 0 when
  it is from −20 W to 0 (a current transformer's noise at night, else the safety net would
  report `gross_unknown` every morning). With a numeric solar there is no floor, so a wrong
  sign stays visible. Also `none` when the raw solar has a number the held template
  cannot read. Built when both powers are usable and the circuit's is enabled; for
  EM/Plug/Net only when the circuit's power went below 0, else
  `power_reason` `gross_power_needs_signed`. `live` is the circuit, solar and gross power
  now, by the same rule.
- **Offset** (`_set_offset`, EM/Plug/Net): the values the template will read now (a new
  solar integral reads 0) give the start; below `START_MIN` (100 kWh) the offset is the
  rest rounded up to whole `OFFSET_STEP` (100 kWh). The Net meter and the subtracted
  returned energy need a value, else `input_not_ready`. Create takes the previewed offset
  and refuses one that is no longer enough (`values_changed`); From power has none.
- **Blocks** (`Blocked`, each an exception key; `blocked_entity` names the input): the
  first one found wins. `daily_check_failed` (the probe did not run) comes first, then
  `solar_already_in_meter` (`_holds_solar`: the device's meter, drawn, returned or circuit
  power already holds the solar's statistic or power at any level of `meter_inputs`, or
  an energy or power sensor the solar is made of), the solar's power (`unsupported_input`,
  `input_disabled`) or solar term, then the chosen method (`no_safe_method` /
  `daily_without_power` when nothing is offered, `not_offered`, `choose_returned`,
  `returned_disabled`, `input_disabled`).
- **Create** plans again with the same choices and refuses a blocked plan, a method that
  is not offered (or From power without a gross power) and an offset that is no longer
  enough or not a whole number of 100 kWh (`values_changed`). Order: held
  template (unless reused), gross power, solar term (unless reused), gross energy; names
  per `Role` from the panel, defaults from `Plan.default_name`. It returns the gross
  meter and the gross power (or None).

### The meters above

A physical meter around the solar's circuit misses the solar too (`solar_above.py`). For
each placed solar, the devices from its place outwards (`devices_above`, mirrored as
`devicesAbove` in `draft.ts`; our rest devices left out) are judged once per request:

1. **Composition:** a meter whose inputs hold the solar counts it (`counted_solars`). No
   statistics are read when that settles every meter.
2. **`judge`** on the hourly mean of the last `JUDGE_DAYS` days, the innermost meter first,
   so an outer one knows whether its child counts the solar: below 0 for hours, never by
   more than the solar gives and most when that is much → `needs`/`fed_in`; compared with
   the children, the difference with sun equals the one at night → `counts`, or does so
   only with the solar added → `needs`/`children`; neither → `unclear`/`mismatch`. The
   comparison needs sun on `MIN_DAYS` days (else `dark`). A solar without a row in an hour
   gives 0 then: Home Assistant writes none for an inverter that is offline at night.
3. A gross meter of ours without this solar (`gross`) and a known EM or plug (`device`)
   need it, also against `counts`: a load outside the tree that runs on the solar's surplus
   makes a net meter look as if it counted. Anything else is `unclear`/`unknown`.

`counts` gives an unticked row and no hint, `dark` a row and no hint (it would come and go
with the weather). The setup lists them all (`above` in the preview, each with its own
`Plan`); only a sure verdict with a method that fits is preselected. "From
power" fits when the power is known to have a sign (`signed`): an EM meter, a plug or a
gross meter of ours (`Above.kind`), or below 0 in the last days or, by month, in the last
`SIGN_DAYS` days. An unsigned one would count the solar twice. `create_solar_setup` takes
the ticked ones, plans each again right before
creating it (the solar helpers of the first are reused) and undoes everything when one
fails. The panel replaces all of them in the draft as one step. The hint `solar_above`
(one per meter: `solar`, `also`, `placed_at`, `verdict`, `why`) covers saved settings; at
the solar's own place it shows only when measured, because the user said the meter counts
the solar. A dismissal keeps the verdict and the solars in its `role`
(`dismissalRole`), so another solar or a doubt that became certain shows it again.

### Sum meters

`create_sum_meter` judges its members with `sum_meter.SolarHolds` on the saved settings.
The solar is every solar source's statistic and power, what they count (energy and power
sensors, e.g. the inverters of a solar sum; not what they subtract, and not the meters of
the settings when the solar is computed by subtracting) and the setup's solar terms and
held templates. A member that is the solar or made only of it is always refused
(`sum_with_solar`), also as a rate member. A member that holds the solar (with unknown
signs, any input counts) is refused unless it is in `gross_ok` (the user marked it as a
gross meter already). A gross meter the setup made (record `gross_energy`) that still
reads something besides the solar is no holder; a path to the solar through such a gross
meter does not count, another path still does. `get` returns the same judgement as
`solar_holds`, so the panel offers the mark only where it can pass. The panel's sum
dialog sends the other sums to *Solar feeds in here…* and checks its members with
`daily_check` on demand, once per member and dialog (a periodic member blocks the sum).
The backend does not check members for periodic meters by design: the check reads the
recorder and gives a preselection with evidence, which is the panel's to show.

### WebSocket commands

All are `{DOMAIN}/<command>`, admin only (`@require_admin`) except `card`. Schemas use
`probatio`.

| Command | Takes | Returns |
|---|---|---|
| `get` | – | Settings with metadata (see `websocket_get`), `hints`, `dismissed_hints`, `inputs`, `solar_holds`, `solar_places`, `solar_counted`, `rest` (per rest device its parent, power, `power_unused` and problem; `removed_outside`, `unsaved`), `used` (there are backups) |
| `validate`, `save` | `base_hash`, `changes` | Issues; `save` writes (backup first), then syncs the rest helpers (`rest_failed`, also from `restore` and `import`) |
| `backups`, `restore` | `backup_id`, `base_hash` | |
| `export`, `import_check`, `import` | `backup_id?`; `base_hash`, `document` | |
| `energy` | `period`, `base_hash` + `changes` (optional, both or neither) | Energy of devices and sources in the period; untracked and warnings follow the draft |
| `card` | `kind`, `period?` (read-only, every user) | The tree, names and consumption, no prices; `rest_of` (rest device -> parent) |
| `create_integral` | `power_entity_id`, `name` | `entity_id`, `stat_rate`, `kind` |
| `create_sum_meter` | `kind`, `name`, `entity_ids`, `rate_entity_ids?`, `rate_name?`, `gross_ok?` | `entity_id`, `stat_rate` |
| `create_rest_device` | `parent` (statistic or `home`), `name`, `power_name` | `entity_id`, `stat_rate` (or None) |
| `add_rest_power` | `stat`, `name` | `stat_rate` |
| `delete_rest_helpers` | `stat` (removed from the settings), `power?` (only the power helper its device no longer uses) | |
| `retry_rest_sync` | – | `rest_failed` |
| `daily_check` | `stats`, `power?` ({energy: power}, draft pairings) | `{evidence: {stat: StatsEvidence}, unknown}` |
| `solar_setup_preview` | `stat`, `solar`, `method?`, `drawn?`, `returned?`, `invert?`, `periodic?` ({entity: bool}), `place?`, `above?` ({stat: method}), `base_hash` + `changes` (both or neither) | The plan, see below |
| `create_solar_setup` | the same, `method` required, `names?` ({role: name}), `offset`, `above?` (list of `stat`, `method`, `offset`, `names?`) | `entity_id`, `stat_rate`, `above` (the same per meter, with its old `stat`) |
| `ignore_suggestion`, `clear_suggestions` | `kind`, `stat`, `parent`; `kind?` | `ignored` |
| `dismiss_hint` | `code`, `kind`, `stat`, `role?`, `hour?`, `day?` | `dismissed` |
| `place_solar` | `solar`, `stat` (a meter, `home` for the house connection, or null) | `places` |

The preview (`Plan.as_dict`): `method`, `suggested`, `rule`, `methods` (`[{method,
offered, verified, reason}]`), `drawn`, `returned`, `invert`, `drawn_candidates` and
`returned_candidates` (`[{entity, disabled}]`), `power` (`circuit`, `solar`, `signed`,
`circuit_from`, `solar_from`: `draft`, `saved`, `paired` or None), `live` (`circuit_w`,
`solar_w`, `gross_w`), `evidence` ({stat: StatsEvidence}), `solar_term` (`kind`,
`reuse`), `helpers` (`[{role, name_default}]`, roles `solar_power`, `solar_energy`,
`power`, `energy`), `offset`, `power_reason`, `blocked`, `blocked_entity`. Errors carry
the `Blocked` keys with `entity_id`; `not_offered` for a refused draft power also `power`
and `why`.

### Hints

`hints.py` computes the hints and `get` returns them with `dismissed_hints`. They need the
entity registry (disabled returned sensors), config entries (members of a sum helper) and
the recorder (energy counted lately, daily resets via `daily_reset.py`), which the panel
cannot see. The recorder queries are guarded by a timeout: a slow recorder leaves out the
hints that need it instead of blocking `get`. Daily resets are read only for the meters of
devices and sources and the members of their sum helpers (what the hints and the sum
dialog use); free meters keep `daily_reset: false`. `dismiss_hint` stores a dismissal. The
card gets no hints.

`returned_energy` (`data`: `entity_id`, `disabled`) needs a solar source that no device
meter holds (`hints.every_solar_held`): a device's meter holds a solar when the user placed
the solar at it (`solar_places`), or when it counts the solar (`hints.counted_solars`):
what it counts (`SolarHolds.counted`, the walk `hold` judges by; for our gross meters what
they add) reaches the solar's statistic, its power (without one, its paired power) or what
they are made of (`SolarHolds.sources`). `get` returns `counted_solars` of its meters as
`solar_counted`. A device whose meter is the solar holds nothing. Then
`async_returned` reads, in one query of the hourly statistics of the last `COUNTED_DAYS`
(3), the `change` of the enabled returned sensors not used in the settings (a hint at
≥ `COUNTED_KWH` 0.01 kWh) and the `min` of the own power (`stat_rate`, else
`paired_power`) of each device with children and a disabled returned sensor (a hint when
it went below −`GROSS_NOISE_W`, 20 W, `stats_probe.sign_evidence`; above that it is a
current transformer's noise). Every solar held, or nothing to read, means
no query. `get` builds one `SolarHolds` for this and `solar_holds`.

### The safety net

`hints.async_watch` watches the gross meters of the solar setup that are devices, found by
their `gross_energy` records (`_gross_meters`: the gross power, the user's inputs, and
the solar terms each one reads). Every hint is `{code, stat, kind, data}`:

- `gross_off` (`data`: `direction` `fall`/`jump`, `hour`, `method`, `change_kwh`,
  `power_kwh?`, `input?`, `cause?` `input`/`sign`/`solar_term`): an hour of the last
  `WATCH_DAYS` (7) whose change differs from the gross power's energy (its hourly mean) by
  more than max(`OFF_KWH` 0.5 kWh, `OFF_SHARE` 30 %), with both two-hour windows around
  it off the same way; a window below −0.5 kWh is a fall in every method. The gross power
  counts only while the device still uses it as its `stat_rate` (`_Gross.compare`);
  without it only falls the next hour does not make up. `input` is the input whose counter
  fell reset-shaped (by ≥ 0.5 kWh to less than `FALL_SHARE` as far from 0), the largest
  fall.
- `gross_unknown` (`hour`, `minutes`, `method`, `input?`): more than `GAP_SECONDS` (1 h)
  without 5-minute rows of the gross meter (From power: its gross power) in the last day,
  without the downtimes. A gap where only the solar's own energy counters had no value
  is the counter path's night pause: no hint.
- `solar_term_short` / `solar_term_high` at the solar source (`role` `production`,
  `entity_id` the term, `day`, `term_kwh`, `source_kwh`, `power`): the term's last full
  local day against the source's own statistic, off by more than max(`TERM_KWH` 0.5 kWh,
  `TERM_SHARE` 15 %); not on a day the term began.

One recorder executor job (`stats_probe.async_read`) reads two `Query`s – a week of hourly
statistics (gross meters, compared powers, inputs, terms and their sources) and a day of
5-minute statistics (gross meters, From power's gross powers, inputs, terms) – plus Home
Assistant's downtimes, together with the other queries of `get`; the `Reading` is kept for
5 minutes per set of queries (`watch_cache` in the runtime data). No window reaches back
further than the recorder's `keep_days`.

**Downtimes** (`stats_probe.read_downtimes`): from the end of one recorder run to the
start of the next; a run that was not closed properly (`closed_incorrect`, or no end)
ended with its last state written (`States.last_updated_ts`). The recorder fills a
downtime with the last values (flat rows, no gaps), so hours around a downtime of
`MIN_DOWNTIME` (10 min) or more are skipped by `gross_off` (unless an input's counter
fell, with the hour below −0.5 kWh), and downtime is not counted as a gap. `RecorderRuns`
and `States` are internal tables of the recorder: they are imported lazily inside a guard,
and any failure gives None; then `gross_off` and `gross_unknown` are left out while the
solar-term check stays (see [ha-compat.md](ha-compat.md)). Each check runs on its own: a
failing check only loses its hint.

## Panel and card (`panel/`)

Lit + TypeScript, built with Rollup into three bundles in
`custom_components/energy_flow_mapper/frontend/`:

- `energy-flow-mapper-panel.js` – the admin panel (`energy-flow-mapper-panel.ts`)
- `energy-flow-mapper-card.js` – small loader on every frontend page (`card-loader.ts`)
- `energy-flow-mapper-card-view.js` – the read-only dashboard card (`card.ts`, `card-config.ts`)

The bundles are **committed** (HACS runs no build step) and must be reproducible: CI rebuilds
them and fails if they differ from the committed files. Rebuild before every commit that
touches `panel/`.

| File | Job |
|---|---|
| `draft.ts` | Pure draft logic, **mirrors `hierarchy.py`** (untracked, coverage, display names, ambiguous devices, counted twice, remove/lift, `set_rate` / `set_source_rate`), plus `replaceChanges` |
| `news.ts` | The "New in …" line shown once after an update |
| `rest.ts` | Which devices are rest devices, why one cannot be made, what a save removes by itself; the rules are in `draft.ts` |
| `groups.ts` | Mirrors `groups.py` |
| `layout.ts` | Automatic diagram layout |
| `export.ts` | Diagram as SVG/PNG, anonymised export |
| `energy-flow-mapper-panel.ts` | The panel: diagram, list, dialogs (power sensors, replace, sum, backups), hints and their texts (`README_ANCHORS` links a safety-net hint to its README section), the draft |
| `solar-setup.ts` | `<efm-solar-setup>`, the *Solar feeds in here…* dialog, see below |
| `evidence.ts` | Sentences and dates of the statistics evidence (`evidenceText`, `inputEvidenceText`, `formatDayTime`, `formatDay`), for the setup, the sum dialog and the hints |
| `card-color-config.ts`, `card-colors.ts` | The card's own colors: the config keys and how they are read (also used by the loader, so kept small), and their CSS (theme names, own colors checked by `CSS.supports`, the `--efm-*` variables) |
| `icons.ts` | Inlined MDI paths (no icon fetch) |
| `localize.ts`, `translations/` | Panel texts EN/DE/FR/IT |
| `types.ts` | Minimal HA frontend types and the WebSocket payloads |

### The solar block

A solar placed at `home` (`SOLAR_AT_HOME`, a drop on Home or *At the house connection* in the
picker) feeds in at the house connection: it is neither free nor at a device, its block leaves
the free sensors, and it holds nothing for the hints (backend and panel). The solar source's
dialog says where a solar feeds in, with *Remove placement*.
`draft.ts` has the pure rules: `solarPlaces` (the saved places whose solar is a source and
whose meter is an electricity device of the draft, device → solars), `freeSolars`,
`solarElsewhere` (a device whose meter still counts a solar placed at another one, from
`solar_counted`; not one above the place, whose meter counts its circuit's solar rightly,
while an inner circuit's gross meter left over after a move outward is one) and `solarDrop` (`place` on a meter that counts the solar, `setup`
elsewhere, null on no device, the solar's own meter, a meter that is the solar, or its
place). `layout` takes `solarPlaces` (device → source rows): each is an item `solar` placed
first below its device, also below one without children or a collapsed one, with an edge `solar` from the block into the device. The panel shows a free
block per free solar at the top of the free sensors (a sun in the folded strip), drags
`{kind: "solar"}` (or *Choose circuit…*, a list of the circuits `solarDrop` allows), calls
`place_solar` or opens the setup, and adds the hint
`solar_elsewhere` (not dismissable, button *Replace with …*). The setup's *My meter already
counts the solar* emits `place`; it shows only where `context.canPlace` (the drop rule)
allows. The card draws the block from `card`'s `solar_places`.

### The setup dialog

`<efm-solar-setup>` renders into the panel's shadow root (no shadow root of its own, so the
dialog styles apply). The panel gives it `hass`, `localize` (not `translate`, which every
HTML element has) and a `SolarSetupContext`: the device `stat` and its `deviceName`, the
draft's `solars`, an optional `solar` to preselect (from the sum dialog), `resume`, `busy`,
`name` and `sensorName`, `draft()` (`{base_hash, changes}` of the panel, or null without
changes) and `reload()` (load the settings again after a `conflict`; the draft is kept).

It calls `solar_setup_preview` on every choice (a late answer for an earlier one is
dropped) and `create_solar_setup` with what the preview showed (method, drawn, returned,
invert, offset, names). Only the user's choices are sent; `periodic` only for the inputs
the user touched. A `conflict` reloads once; a pick or method the backend no longer
offers is dropped with a note; a refused draft power (`not_offered` with `power` and
`why`) is named with the way on; any other failure keeps the last preview and offers
*Try again*.

Events (none bubble):

- `close`;
- `place` (`{stat, solar}`): *My meter already counts the solar*; the panel places the
  solar and closes the setup;
- `created` (`SolarCreatedDetail`: `stat`, `entity_id`, `stat_rate`, `old`, `name`): the
  panel loads the settings again and puts the gross meter in the device's place
  (`_replace`, one undo step), also when the dialog was closed meanwhile;
- `failed` (`{error}`): the panel shows the error, the dialog stays and checks again;
- `set-solar-power` (`{solar, state}`) and `set-circuit-power` (`{stat, state}`): the
  panel opens the power dialog of the solar source or the device and, on OK, Cancel or
  Escape, opens the setup again with `resume: state`;
- `open-settings` (`{entity_id}`): HA's entity settings (a disabled sensor).

`SolarSetupState` (`solar`, `choices`, `names`) is what the setup hands out in those two
events and takes back as `context.resume`, so it comes back as the user left it.

### Python and TypeScript parity

Rules that both sides compute (untracked consumption, coverage, plausibility, rest devices, device names
like the energy dashboard) live in `hierarchy.py` **and** `draft.ts`. Change both in the same
commit and add a test on both sides with the same example.

### Per-browser switches

Stored in `localStorage` (per browser, not per user):

- `energy_flow_mapper.helper_marks` – "Mark helpers" (off by default)
- `energy_flow_mapper.free_collapsed` – free sensors column folded
- `energy_flow_mapper.coverage` – coverage shown at Home
- `energy_flow_mapper.orientation` – horizontal or vertical diagram
- `energy_flow_mapper.draft` – the kept draft of unsaved changes
- `energy_flow_mapper.news` – the version whose "New in …" line is closed (`news.ts`)

## Translations

EN is the base (`strings.json` + `translations/en.json`), plus DE, FR, IT, for the backend and
for `panel/src/translations/`. Every new user-facing string goes into all of them in the same
change; `tests/test_translations.py` and `panel/test/localize.test.ts` check that the keys match.
