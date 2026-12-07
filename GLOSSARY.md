# DroneDesktop

A personal logbook for one drone pilot: the flights they fly, the packs and aircraft they fly with, and the records recreational and Part 107 flying expect.

## Flying

**Flight**:
One takeoff-to-landing on one pack, bounded by a Start and a Stop. Two hops on the same pack are two flights.
_Avoid_: Sortie, run, pack (as a unit of flying)

**Stop missed**:
A flight that was never stopped, left with no end time until fixed by hand.
_Avoid_: Open flight, dangling flight

**Session**:
A run of flights at one spot under one flight mode. It ends by End, by starting a session at another spot, or by a stale close.
_Avoid_: Outing, day, trip

**Stale close**:
The app ending a forgotten session at its last Stop, after a long gap with no flying or when the day changes.
_Avoid_: Timeout, auto-end

**Session summary**:
What a session amounted to: its flights, airtime, packs and aircraft flown, crashes and notes.
_Avoid_: Report, recap, debrief

**Put-away**:
The skippable list of what to do after flying for sessions that have ended: fix Stop missed flights, clear crashes, charge or store Used packs, back up.
_Avoid_: Debrief, wrap-up, post-flight, routine

**Spot**:
A named place the pilot flies from.
_Avoid_: Location, field, site

**FRIA spot**:
A spot that lies inside an FAA-recognized identification area, where an aircraft without Remote ID may fly.
_Avoid_: FRIA field, club field

**Flight mode**:
The rules a session is flown under: Recreational or Part 107.
_Avoid_: Fun / work, hobby / commercial

**Recreational**:
Flight mode for flying under the recreational exception; the default, with the fewest details.
_Avoid_: Hobby, fun

**Part 107**:
Flight mode for flying under the FAA's small UAS rule, carrying per-session compliance details.
_Avoid_: Commercial, work

**Checklist**:
The pilot's editable list of items to tick before flying, one for each flight mode.
_Avoid_: Template, checklist template, preflight (as the list)

**Preflight check**:
One session's ticked copy of its flight mode's checklist: done, partial or skipped, with when each item was ticked.
_Avoid_: Checklist run, inspection, preflight (as a record)

**Weather check**:
One timed set of weather picks for a session (wind, gusts, visibility, clouds, temperature, precipitation), offered at Part 107 setup and optional on Recreational; a session can have several.
_Avoid_: Weather report, conditions, METAR

## Equipment

**Aircraft**:
Anything that flies: it has flights, registrations and a Remote ID method.
_Avoid_: Drone (as a category), quad, rig

**Remote ID method**:
How an aircraft meets Remote ID: Standard (built in), Module (a RID module fitted), or FRIA only.
_Avoid_: RID status, broadcast type

**Gear**:
Non-flying equipment such as radios, goggles, chargers and cameras, tracked only for maintenance.
_Avoid_: Equipment, accessories

**Aircraft kind**:
What an aircraft is flown for: FPV or Camera.
_Avoid_: Type, class, category (for aircraft)

**Gear category**:
What a piece of gear is: Radio, Goggles, Charger, Camera, RID module or Other.
_Avoid_: Kind, type (for gear)

**RID module**:
A broadcast Remote ID module, kept as gear with its serial and fitted to one aircraft at a time.
_Avoid_: Beacon, transponder, RID tag

**Pack**:
A rechargeable battery that powers flights.
_Avoid_: Battery, lipo, smart battery

**Pack number**:
The number the app gives a pack when it is added, written on its sticker; numbers only go up and are never reused.
_Avoid_: Label, pack ID, name (for a pack)

**Fits**:
The aircraft a pack can power; a pack fits one or many aircraft, and its FPV or camera side comes from them.
_Avoid_: Compatible, assigned, belongs to

**Charge state**:
Where a pack stands: Charged, Used, Storage or Retired.
_Avoid_: Status, health

**Used**:
The charge state of a pack that has been flown since it was last charged.
_Avoid_: Needs charge, empty, flat

**Retired**:
The charge state of a pack that will never fly again, including damaged ones; aircraft and gear can be Retired too, keeping their history, and unlike a pack can be brought back.
_Avoid_: Dead, archived, damaged (as a state), deleted

**Cycle**:
One recharge of a pack after use: setting a Used pack to Charged or to Storage. Extra flights on a Used pack, and Storage to Charged, add no cycle.
_Avoid_: Charge count, flight count

**Pack note**:
A dated note on one pack, of one kind: Puffed, Damaged, OK again or Other.
_Avoid_: Health check, pack log, battery note

**Flagged pack**:
A pack whose latest Puffed or Damaged note has no OK again note after it; flying it is warned, never blocked.
_Avoid_: Damaged pack, bad pack, unsafe

**Retire? hint**:
A quiet suggestion to retire a pack that is flagged or has reached 150 cycles; retiring stays the pilot's tap.
_Avoid_: End of life, worn out

**Pack reminder**:
A quiet line on Today for packs left Charged 3 days or Used 7 days, asking to store or charge them.
_Avoid_: Notification, alert, storage warning

**Maintenance entry**:
A dated record of work on one aircraft or piece of gear, of one kind: Repair, Part swap, Firmware, Inspection or Other.
_Avoid_: Service, repair log, ticket

**Inspection**:
The maintenance entry kind for a full check of an aircraft; it is the only kind that resets the inspection count.
_Avoid_: Check-up, service

**Crash check**:
An aircraft or pack that was flying in a crash and hasn't been looked at since; it never blocks flying.
_Avoid_: Grounded, damaged, needs repair

**Needs attention**:
The list on Today of what to deal with before flying: reportable accidents, crash checks, inspections due and expiry lines.
_Avoid_: Alerts, warnings, issues

**Inspection due**:
An aircraft that has flown 25 flights since its last inspection, or since it was added.
_Avoid_: Overdue, service due

## Records

**Crash**:
Any unplanned impact or landing the pilot flags on a flight.
_Avoid_: Incident, mishap

**Reportable accident**:
A crash under Part 107 that meets the FAA's reporting test and must be reported within 10 days.
_Avoid_: Incident, accident (unqualified)

**Backup**:
One file holding all of the pilot's logbook data, saved by hand and restorable onto any device.
_Avoid_: Sync, snapshot, save

**Restore**:
Replacing all logbook data on a device with the contents of a backup.
_Avoid_: Import, merge, load

**Sync**:
Keeping the whole logbook the same on the pilot's devices, automatically, by way of the synced copy.
_Avoid_: Backup, merge

**Synced copy**:
The one online copy of the logbook that signed-in devices send to and receive from.
_Avoid_: Cloud backup, server data

**Safety copy**:
A logbook a device held just before sync replaced it, kept on that device: one for the pilot's last choice and one for the last routine update.
_Avoid_: Backup, undo

**Flight export**:
A spreadsheet file of chosen flights for reading elsewhere; it is never restored.
_Avoid_: Backup, report, CSV backup

**Flight filter**:
One set of conditions picking flights (dates, mode, aircraft, pack, spot, crashes, weather, time, text), shared by Flights and Stats.
_Avoid_: Query, search (as the whole set), view

**Stats**:
The page under More that totals and breaks down the flights a flight filter picks.
_Avoid_: Totals, reports, analytics, dashboard

**Pilot registration**:
The pilot's recreational FAA registration number, shared by all their recreational aircraft.
_Avoid_: Recreational reg, FAA number

**Aircraft registration**:
The Part 107 FAA registration number belonging to one aircraft.
_Avoid_: Part 107 reg, tail number

**Papers**:
The pilot's own documents kept in the app: pilot registration, TRUST and Part 107 certificate, with their expiry or due dates.
_Avoid_: Credentials, documents, licences

**Papers card**:
The full-screen view of the papers that apply to the current flight mode and aircraft, for showing to an officer.
_Avoid_: ID card, officer mode, license screen

**Expiry line**:
A quiet line in needs attention for a registration or Part 107 recurrent training due within 30 days, or past due.
_Avoid_: Renewal alert, expiry warning
