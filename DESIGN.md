# Design

## Product identity

- **What and for whom:** a free, non-commercial app for people who use German public transport: departures at a stop, connections between stops, and saved trips.
- **Feel:** clear and reliable, never loud.
- **Real-world anchors:** the departure board in the station hall (Anzeiger) and the printed line map (Netzplan).
- **Constraints:** Anzeiger is dark only. Netzplan has light and dark. Text contrast is at least 4.5:1 and line contrast at least 3:1 in every colour set.

## Decisions (2026-12-25)

Picked by the owner from the prototypes in `docs/design/prototypes/`. The build order is in `plans/010-layouts-trips-and-features.md`.

- **Navigation: three tabs, Now, Plan, Trips.** Settings is an icon in the header of each tab, not a tab. The one-screen option was rejected; it hid saved trips, which are needed for planning.
- **Layouts: Anzeiger and Netzplan, both kept, Bahnsteig removed.** Each has its own strengths, so the rider chooses. They are different layouts, not colour skins: Anzeiger is rows on a board, Netzplan is lines with stops. Both have the same tabs and behaviour. This replaces the rule "a skin never changes layout" from `plans/009-ui-skins-redesign.md`.
- **Material guidelines** set how the app behaves: native tab bar and back gesture, 48 dp touch targets, bottom sheets, states, short motion. The colours, fonts, shapes and rows are our own. A Material floating toolbar is for actions on a page, not for tabs, so it comes only to the connection screen, with Save, Share and Remind me.
- **Saved trips** keep the exact connection: date, times, platforms and changes.
- **Features to build:** minimum time to change trains; reminder to leave, with fixed and custom times; Home and Work places with "Take me home"; share a trip as text.
- **The reminder counts from the departure of the first train,** not from the walk to the stop.

## Colours

Colour is a setting of its own, separate from the layout. It has two parts:

- **Family:** Blue display, Ocean 1974, Trains 1986. The owner likes all three, so all three ship.
- **Strength:** Muted or Full.

**The default is Ocean 1974 in Full.** The owner chose it over Muted, which was the first pick.

The first Full version of Blue display was too strong on the screen in both layouts. The values in [palettes.md](docs/design/palettes.md) are the calmer version: a darker, greyer blue on the board, and near-white paper with softer line colours on the map. The owner rejected the "Quiet" greys.

## Typography

Two font pairs ship and the rider chooses in Settings: **Station sign** (the default) and **Road sign**. The owner wants both.

| Pair | Layout | Family | Weights |
| --- | --- | --- | --- |
| Station sign | Anzeiger | [Barlow Semi Condensed](https://fonts.google.com/specimen/Barlow+Semi+Condensed) | 400, 500, 600, 700 |
| Station sign | Netzplan | [Jost](https://fonts.google.com/specimen/Jost) | 400, 500, 600, 700 |
| Road sign | Anzeiger | [Overpass Mono](https://fonts.google.com/specimen/Overpass+Mono) | 400, 500, 600, 700 |
| Road sign | Netzplan | [Overpass](https://fonts.google.com/specimen/Overpass) | 400, 500, 600, 700 |

Each family sets all text and numbers of its layout.

- **Why:** all of them come from signs. Overpass follows the lettering of road signs. Barlow Semi Condensed is narrow, so long stop names fit in a board row. Jost has the geometric shapes of German print from the 1920s, which suits a line map.
- **Numbers:** turn on `tabular-nums` for times, platforms and countdowns.
- **Weak spots:** Barlow has no capital ẞ, and its capital I and small l look alike. Do not set text that has ß in capitals.
- **Licence:** SIL Open Font License 1.1 for all four families. Source packages: `@expo-google-fonts/barlow-semi-condensed`, `jost`, `overpass-mono` and `overpass`.

| Size / line height | Use |
| --- | --- |
| 28 / 34 | Screen title, the one large time |
| 20 / 26 | Section heading |
| 16 / 22 | Stop names, times in a row |
| 14 / 20 | Running text, notices |
| 12 / 16 | Captions, labels |
