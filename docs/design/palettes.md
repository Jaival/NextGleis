# Colour sets

Final values from `prototypes/colours-and-fonts.html`. Every text pair is at least 4.5:1 and every
line colour on paper at least 3:1. The default is Ocean 1974, full.

Sources: [Produktfarben der Bundesbahn](https://de.wikipedia.org/wiki/Produktfarben_der_Deutschen_Bundesbahn),
[RAL railway colours](https://de.wikipedia.org/wiki/RAL-Eisenbahnfarben).

`lib/palettes.ts` holds these values. What the tables do not name is derived there:

- Cancelled has a red of its own per layout and strength.
- U-Bahn has the colour of the S-Bahn. High-speed and other long-distance trains share one colour.
- Soft tints, chips and form outlines are mixes of two colours from the same column.

## Anzeiger (dark only)

| Role | Blue display, full | Blue display, muted | Ocean 1974, full | Ocean 1974, muted | Trains 1986, full | Trains 1986, muted |
| --- | --- | --- | --- | --- | --- | --- |
| background | `#132a60` | `#1b2340` | `#07303d` | `#17292f` | `#161819` | `#1e2122` |
| raised surface | `#1a336f` | `#212a4a` | `#0b3a49` | `#1d3138` | `#1d2021` | `#242829` |
| tile | `#264384` | `#2c3659` | `#124b5c` | `#283f47` | `#2a2e2f` | `#313637` |
| line 1 | `#1f3976` | `#262f50` | `#0f4150` | `#22383f` | `#252829` | `#2b2f30` |
| line 2 | `#2f4a8c` | `#344066` | `#1c5667` | `#304a53` | `#34393a` | `#3a4041` |
| line 3 | `#7089c6` | `#56638f` | `#4a7f8f` | `#547079` | `#596061` | `#5b6364` |
| text | `#f2f5fc` | `#dde2ef` | `#f6e9cb` | `#ddd4bf` | `#f1f4f2` | `#d9dedb` |
| dim text | `#b4c2e4` | `#a3adca` | `#a9c0bf` | `#9fadac` | `#a5adab` | `#9ba3a1` |
| accent | `#a9c5ff` | `#b3c0e2` | `#ff8b45` | `#d7a17c` | `#5cc4b5` | `#8fbcbb` |
| text on accent | `#132a60` | `#1b2340` | `#07232c` | `#17292f` | `#161819` | `#1e2122` |
| time | `#f2f5fc` | `#dde2ef` | `#f6e9cb` | `#ddd4bf` | `#f1f4f2` | `#d9dedb` |
| line tag | `#2f58ac` | `#38446c` | `#f6e9cb` | `#2f4851` | `#f1f4f2` | `#3a4041` |
| line tag text | `#ffffff` | `#e3e8f4` | `#07303d` | `#e6dfcd` | `#161819` | `#e4e8e5` |
| platform tile | `#d5e1f8` | `#b3c0e2` | `#f6e9cb` | `#cdbf9f` | `#dfe5e1` | `#b9c6c2` |
| platform text | `#132a60` | `#1b2340` | `#07303d` | `#17292f` | `#161819` | `#1e2122` |
| delay | `#ffd257` | `#e3b57c` | `#ffd84f` | `#e3c777` | `#fad201` | `#e2c069` |
| on time | `#b4e0c0` | `#a9c9b2` | `#a8dcb8` | `#a3c3ab` | `#8fd6a6` | `#a0c4ac` |
| S-Bahn | `#2f58ac` | `#38446c` | `#f6e9cb` | `#2f4851` | `#1f776c` | `#3f7770` |
| regional train | `#2f58ac` | `#38446c` | `#f6e9cb` | `#2f4851` | `#c24a26` | `#a65a45` |
| tram | `#2f58ac` | `#38446c` | `#f6e9cb` | `#2f4851` | `#8c5791` | `#7f6775` |
| bus | `#2f58ac` | `#38446c` | `#f6e9cb` | `#2f4851` | `#41669f` | `#4d668e` |
| long distance | `#2f58ac` | `#38446c` | `#f6e9cb` | `#2f4851` | `#b32834` | `#9a4a4d` |

## Netzplan

### Blue display

| Role | full, light | full, dark | muted, light | muted, dark |
| --- | --- | --- | --- | --- |
| paper | `#f6f8fc` | `#111a33` | `#eef1f5` | `#181e33` |
| ink | `#1c2b5a` | `#e9eefa` | `#2a3350` | `#dbe0ec` |
| dim text | `#505c82` | `#a6b1d0` | `#555f7b` | `#a0a9c2` |
| rule | `#d3dbeb` | `#2a3761` | `#d2d8e3` | `#2f3854` |
| stop dot fill | `#ffffff` | `#111a33` | `#f9fafc` | `#181e33` |
| you-are-here | `#f5c93d` | `#f5c93d` | `#e2c56f` | `#d8bd6e` |
| delay | `#a83c0c` | `#ffa66b` | `#8f4a24` | `#e0a37a` |
| on time | `#1c6a42` | `#84d29a` | `#3d6b50` | `#98c4a5` |
| bar | `#dbe5f6` | `#1b2748` | `#dde3ee` | `#20284a` |
| bar text | `#1c2b5a` | `#e9eefa` | `#2a3350` | `#dbe0ec` |
| bar dim text | `#4a5780` | `#a6b1d0` | `#505a77` | `#a0a9c2` |
| text on a line colour | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` |
| S-Bahn | `#2b63b3` | `#3a6fbd` | `#4a6b9c` | `#53739f` |
| regional train | `#26794a` | `#2b7a4d` | `#477660` | `#4d7a65` |
| tram | `#bd3b4b` | `#c24a59` | `#a0555e` | `#a45d67` |
| bus | `#7d4b9c` | `#8a5caf` | `#7a6391` | `#7f6a99` |
| long distance | `#33457f` | `#6171b3` | `#3c486e` | `#636f9c` |

### Ocean 1974

| Role | full, light | full, dark | muted, light | muted, dark |
| --- | --- | --- | --- | --- |
| paper | `#f5e9cb` | `#08262f` | `#ebe7db` | `#192a30` |
| ink | `#0b4151` | `#f6e9cb` | `#26454e` | `#ddd4bf` |
| dim text | `#4b6466` | `#a8bcba` | `#56676a` | `#9dabaa` |
| rule | `#dccfae` | `#1d4550` | `#d5d0c0` | `#2e444c` |
| stop dot fill | `#fffaf0` | `#08262f` | `#f8f6ef` | `#192a30` |
| you-are-here | `#ff9a3d` | `#ff9a3d` | `#dfae7c` | `#d7a17c` |
| delay | `#a8321a` | `#ffd84f` | `#8f4a24` | `#e3c777` |
| on time | `#23633f` | `#a0d8b0` | `#3f6a4c` | `#a3c3ab` |
| bar | `#0b4151` | `#0f3a47` | `#d8d8cd` | `#20353c` |
| bar text | `#f6e9cb` | `#f6e9cb` | `#26454e` | `#ddd4bf` |
| bar dim text | `#a9c4c4` | `#a8bcba` | `#4f6063` | `#9dabaa` |
| text on a line colour | `#ffffff` | `#08262f` | `#ffffff` | `#192a30` |
| S-Bahn | `#0f6079` | `#5fb6d0` | `#45707d` | `#8db4c0` |
| regional train | `#c24a08` | `#ff8b45` | `#a05e3c` | `#d3a081` |
| tram | `#8a1c36` | `#e88a9c` | `#85525c` | `#c79aa2` |
| bus | `#6c6640` | `#b9b07c` | `#6f6b55` | `#b3ad92` |
| long distance | `#072f3b` | `#f6e9cb` | `#2c4d57` | `#ddd4bf` |

### Trains 1986

| Role | full, light | full, dark | muted, light | muted, dark |
| --- | --- | --- | --- | --- |
| paper | `#e4e8e5` | `#171a1a` | `#dde2df` | `#1e2222` |
| ink | `#1c2221` | `#eef2ef` | `#2b3231` | `#d9dedb` |
| dim text | `#505957` | `#a3adaa` | `#505856` | `#9ca5a2` |
| rule | `#c9d0cc` | `#333938` | `#c5ccc8` | `#363d3c` |
| stop dot fill | `#fbfcfb` | `#171a1a` | `#f4f6f5` | `#1e2222` |
| you-are-here | `#fad201` | `#fad201` | `#e0c676` | `#d3bb6d` |
| delay | `#a33414` | `#ffa07a` | `#86401f` | `#e0a37a` |
| on time | `#22653a` | `#8fd6a6` | `#38634a` | `#a0c4ac` |
| bar | `#1f7268` | `#1f2f2d` | `#c6d6d2` | `#283331` |
| bar text | `#ffffff` | `#eef2ef` | `#2b3231` | `#d9dedb` |
| bar dim text | `#d0ebe6` | `#a9b8b4` | `#465250` | `#a3aeab` |
| text on a line colour | `#ffffff` | `#ffffff` | `#ffffff` | `#ffffff` |
| S-Bahn | `#1f7268` | `#267d72` | `#3f7770` | `#447b74` |
| regional train | `#bd4619` | `#c24f26` | `#a65a45` | `#aa604b` |
| tram | `#85508b` | `#93609a` | `#7f6775` | `#856d7b` |
| bus | `#3a5f96` | `#4a70a8` | `#4d668e` | `#58719a` |
| long distance | `#a3202a` | `#ba3a45` | `#9a4649` | `#a7575b` |
