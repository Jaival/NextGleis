import type { Messages } from './en';

function plural(count: number, one: string, other: string): string {
  return count === 1 ? one : other;
}

// German uses a decimal comma and a space before units.
function decimal(value: number): string {
  return value.toFixed(1).replace('.', ',');
}

export const de: Messages = {
  // Tabs
  'tabs.now': 'Jetzt',
  'tabs.plan': 'Planen',
  'tabs.trips': 'Reisen',

  // Shared
  'common.offline': 'Du bist offline',
  'common.pullToRetry': 'Zum Aktualisieren nach unten ziehen und erneut versuchen.',
  'common.cancel': 'Abbrechen',
  'common.done': 'Fertig',
  'common.minutes': (minutes) => `${minutes} Min.`,
  'common.duration': (hours, minutes) =>
    hours === 0
      ? `${minutes} Min.`
      : minutes === 0
        ? `${hours} Std.`
        : `${hours} Std. ${minutes} Min.`,
  'common.distance': (metres) => (metres < 1000 ? `${metres} m` : `${decimal(metres / 1000)} km`),

  // Platform and countdown
  'platform.label': 'Gleis',
  'countdown.now': 'jetzt',
  'countdown.label': (minutes) => `in ${minutes} ${plural(minutes, 'Minute', 'Minuten')}`,
  'countdown.short': (minutes) => `in ${minutes} Min.`,

  'column.time': 'Zeit',
  'column.line': 'Linie',
  'column.to': 'Nach',
  'column.from': 'Von',
  'column.stop': 'Halt',
  'column.platform': 'Gleis',

  // Errors
  'error.title': 'Etwas ist schiefgelaufen',
  'error.message': 'In der App ist ein Fehler aufgetreten. Deine Favoriten sind sicher.',
  'error.retry': 'Erneut versuchen',

  // Home
  'home.nextTrip': (day) => `Nächste Reise, ${day}`,
  'home.whereTo': 'Wohin?',
  'home.stations': 'Haltestellen',
  'home.routes': 'Routen',
  'home.noStations': 'Noch keine Haltestellen',
  'home.noStationsMessage':
    'Such oben eine Haltestelle und markiere sie mit dem Stern, um ihre Abfahrten direkt zu öffnen.',
  'home.noRoutes': 'Noch keine Routen',
  'home.noRoutesMessage':
    'Such eine Verbindung im Tab „Planen“ und tippe auf den Stern, um sie hier zu speichern.',

  // Home and Work
  'places.title': 'Meine Orte',
  'places.text':
    'Mit einer Haltestelle für Zuhause zeigt „Jetzt“ deine nächste Verbindung nach Hause, ab der Haltestelle in deiner Nähe. Bist du zu Hause, zeigt es den Weg zur Arbeit. Dafür braucht die App deinen Standort.',
  'places.home': 'Zuhause',
  'places.work': 'Arbeit',
  'places.homeChoose': 'Haltestelle für Zuhause wählen',
  'places.workChoose': 'Haltestelle für die Arbeit wählen',
  'places.notSet': 'Nicht gesetzt',
  'places.remove': 'Entfernen',
  'places.removeLabel': (place) => `Haltestelle für ${place} entfernen`,
  'places.homeGo': 'Nach Hause',
  'places.workGo': 'Zur Arbeit',
  'places.homeArrive': (time) => `Nach Hause, Ankunft ${time}`,
  'places.workArrive': (time) => `Zur Arbeit, Ankunft ${time}`,

  // Nearby
  'nearby.title': 'In der Nähe',
  'nearby.askTitle': 'Haltestellen in deiner Nähe',
  'nearby.askMessage':
    'Erlaube den Standortzugriff, dann zeigt NextGleis die Haltestellen, die du schnell zu Fuß erreichst.',
  'nearby.askButton': 'Standort verwenden',
  'nearby.deniedTitle': 'Standortzugriff ist aus',
  'nearby.deniedMessage':
    'Schalte ihn in den Systemeinstellungen ein, um Haltestellen in deiner Nähe zu sehen.',
  'nearby.openSettings': 'Einstellungen öffnen',
  'nearby.error': 'Haltestellen in deiner Nähe konnten nicht geladen werden.',
  'nearby.retry': 'Erneut versuchen',
  'nearby.empty': 'Keine Haltestelle in Fußnähe.',
  'nearby.itemLabel': (name, distance) => `Abfahrten für ${name} anzeigen, ${distance} entfernt`,

  // Search
  'search.placeholder': 'Haltestelle, z. B. Frankfurt Hbf',
  'search.label': 'Haltestellensuche',
  'search.clear': 'Suche löschen',
  'search.idleTitle': 'Haltestelle finden',
  'search.idleMessage':
    'Gib mindestens zwei Buchstaben einer Haltestelle ein, um ihre Abfahrten zu sehen.',
  'search.offlineMessage': 'Verbinde dich mit dem Internet, um Haltestellen zu suchen.',
  'search.errorTitle': 'Etwas ist schiefgelaufen',
  'search.errorMessage':
    'Die Ergebnisse konnten nicht geladen werden. Prüf deine Verbindung und versuch es erneut.',
  'search.noMatches': 'Keine Treffer',
  'search.noMatchesMessage': (query) =>
    `Nichts gefunden für „${query}“. Versuch eine andere Schreibweise.`,
  'search.itemLabel': (name) => `Abfahrten für ${name} anzeigen`,

  // Board
  'board.fallbackTitle': 'Haltestelle',
  'board.addFavorite': (name) => `${name} zu Favoriten hinzufügen`,
  'board.removeFavorite': (name) => `${name} aus Favoriten entfernen`,
  'board.showLine': (line) => `Linie ${line} einblenden`,
  'board.hideLine': (line) => `Linie ${line} ausblenden`,
  'board.offlineLoading': 'Verbinde dich mit dem Internet, um die Abfahrten zu laden.',
  'board.offlineStale': 'Die Abfahrten werden aktualisiert, sobald du wieder online bist.',
  'board.offlineStaleArrivals': 'Die Ankünfte werden aktualisiert, sobald du wieder online bist.',
  'board.error': 'Abfahrten konnten nicht geladen werden',
  'board.filteredTitle': 'Alles ausgeblendet',
  'board.filteredMessage': 'Tippe oben auf eine Linie, um ihre Abfahrten wieder einzublenden.',
  'board.filteredDirectionsMessage':
    'Halte oben eine Linie gedrückt, um ihre Richtungen wieder einzublenden.',
  'board.emptyTitle': 'Keine Abfahrten',
  'board.emptyMessage': 'In den nächsten Stunden fährt hier nichts ab.',
  'board.emptyMessageArrivals': 'In den nächsten Stunden kommt hier nichts an.',
  'board.arrivalsUnavailableTitle': 'Ankünfte nicht verfügbar',
  'board.arrivalsUnavailableMessage': 'Für diese Haltestelle sind keine Ankünfte verfügbar.',
  'board.disruptions': (count) =>
    `${count} ${plural(count, 'Störungsmeldung', 'Störungsmeldungen')}`,
  'board.showNotices': 'Störungsmeldungen anzeigen',
  'board.hideNotices': 'Störungsmeldungen ausblenden',
  'board.loading': 'Abfahrten werden geladen',
  'board.loadingArrivals': 'Ankünfte werden geladen',
  'board.departures': 'Abfahrten',
  'board.arrivals': 'Ankünfte',
  'board.modeLabel': 'Abfahrten oder Ankünfte',
  'board.laterDepartures': 'Spätere Abfahrten',
  'board.laterArrivals': 'Spätere Ankünfte',
  'board.showTimes': (line, place) => `Alle Zeiten von ${line} ${place} anzeigen`,
  'board.hideTimes': (line, place) => `Zeiten von ${line} ${place} ausblenden`,
  'board.chooseDirections': (line) => `Richtungen für ${line} wählen`,
  'board.directionsMessage': 'Abfahrten anzeigen in Richtung:',
  'board.showAll': 'Alle zeigen',
  'board.longDistanceHidden': (count) =>
    `${count} ${plural(count, 'Fernzug', 'Fernzüge')} ausgeblendet (Deutschlandticket-Modus)`,

  // Departures and journeys
  'departure.unknownDirection': 'Richtung unbekannt',
  'departure.unknownOrigin': 'Herkunft unbekannt',
  'departure.unlabelledLine': 'Linie ohne Bezeichnung',
  'departure.platform': (platform) => `Gleis ${platform}`,
  'departure.platformShort': (platform) => `Gl. ${platform}`,
  'departure.platformMoved': (planned, platform) => `Gl. ${planned} → ${platform}`,
  'departure.platformChanged': (platform, planned) =>
    `Gleiswechsel auf ${platform}, geplant war ${planned}`,
  'departure.to': (direction) => `nach ${direction}`,
  'departure.from': (origin) => `von ${origin}`,
  'departure.departs': (time) => `Abfahrt ${time}`,
  'departure.arrives': (time) => `Ankunft ${time}`,
  'departure.delayedBy': (minutes) => `${minutes} Minuten verspätet`,
  'status.onTime': 'Pünktlich',
  'status.cancelled': 'Fällt aus',
  'status.skipsStop': (stop) => `Kein Halt in ${stop}`,
  'status.delayed': (minutes) => `+${minutes} Min.`,

  'service.db': 'DB',
  'service.rail': 'Zug',
  'service.transit': 'Nahverkehr',
  'service.dbDescription': 'Zug der Deutschen Bahn',
  'service.railDescription': 'Zug',
  'service.transitDescription': 'Nahverkehr',

  'journey.direct': 'Direkt',
  'journey.changes': (count) => `${count} ${plural(count, 'Umstieg', 'Umstiege')}`,
  'journey.walk': (minutes, place) =>
    place ? `${minutes} Min. Fußweg nach ${place}` : `${minutes} Min. Fußweg`,
  'journey.change': (place) => (place ? `Umstieg in ${place}` : 'Umstieg'),
  'journey.summary': (departure, arrival) => `Abfahrt ${departure}, Ankunft ${arrival}`,
  'journey.departureDelayed': (minutes) => `Abfahrt ${minutes} Minuten verspätet`,
  'journey.then': ', dann ',
  'journey.hasNotices': 'mit Störungsmeldungen',
  'journey.exit': 'Ausstieg',
  'journey.now': 'Jetzt',
  'journey.openHint': 'Zeigt jeden Umstieg und jedes Gleis dieser Verbindung',
  'journey.title': 'Verbindung',
  'journey.changeAt': (station) => `Umstieg in ${station}`,
  'journey.changeTime': (minutes) => `${minutes} Min. Umsteigezeit`,
  'journey.platformChange': (from, to) => `Gleis ${from} → Gleis ${to}`,
  'journey.samePlatform': (platform) => `Gleiches Gleis (${platform})`,
  'journey.nextPlatform': (platform) => `Weiter ab Gleis ${platform}`,
  'journey.tight': 'Knapper Anschluss',
  'journey.missed': 'Dieser Anschluss wird voraussichtlich verpasst',
  'journey.findOther': 'Andere Verbindung suchen',
  'journey.missedRide': 'Diese Fahrt verpasst',
  'journey.nextOption': 'Nächste Möglichkeit zeigen',
  'journey.replaceTitle': 'Alte Reise ersetzen?',
  'journey.replaceMessage': (trip, day, time) =>
    `${trip}, ${day} um ${time}, steht noch in Reisen.`,
  'journey.replaceReminder': 'Die Erinnerung dazu wird auch entfernt.',
  'journey.replace': 'Ersetzen',
  'journey.keepBoth': 'Beide behalten',
  'journey.goneTitle': 'Verbindung nicht verfügbar',
  'journey.goneMessage': 'Vielleicht ist sie schon abgefahren. Geh zurück und such erneut.',

  'journey.save': 'Diese Verbindung speichern',
  'journey.unsave': 'Diese Verbindung aus Reisen entfernen',
  'journey.saveShort': 'Speichern',
  'journey.saved': 'Gespeichert',
  'journey.shareShort': 'Teilen',
  'journey.share': 'Diese Verbindung teilen',

  // Reminder to leave
  'remind.title': 'Losgeh-Erinnerung',
  'remind.short': 'Erinnern',
  'remind.open': 'Ans Losgehen erinnern',
  'remind.change': (time) => `Erinnerung um ${time}. Ändern`,
  'remind.at': (time) => `Erinnerung um ${time}`,
  'remind.before': 'Vor der Abfahrt',
  'remind.beforeLabel': (minutes) => `${minutes} Minuten vor der Abfahrt`,
  'remind.ownTime': 'Eigene Uhrzeit',
  'remind.pickTime': 'Wählen',
  'remind.set': (day, time, duration) => `Klingelt ${day} um ${time}, ${duration} vor der Abfahrt`,
  'remind.none': 'Keine Erinnerung gesetzt',
  'remind.past': 'Diese Uhrzeit ist schon vorbei',
  'remind.delay':
    'Kommt später eine Verspätung dazu, verschiebt sich die Erinnerung nur, solange die App offen ist.',
  'remind.remove': 'Entfernen',
  'remind.removeLabel': 'Erinnerung entfernen',
  'remind.denied':
    'Mitteilungen sind für NextGleis ausgeschaltet. Die App kann dich nicht erinnern.',
  'remind.inexact': 'Erlaube genaue Wecker, sonst klingelt Android vielleicht eine Stunde zu spät.',
  'remind.allow': 'Erlauben',
  'remind.leave': (service) => `Zeit loszugehen: ${service}`,
  'remind.cancelled': (service) => `Fällt aus: ${service}`,

  // Saved trips
  'trips.title': 'Reisen',
  'trips.emptyTitle': 'Keine gespeicherten Reisen',
  'trips.emptyMessage':
    'Öffne eine Verbindung in „Planen“ und tippe auf „Reise speichern“. Sie bleibt hier mit Datum, Zeiten und Gleisen.',
  'trips.ends': (from, to) => `${from} → ${to}`,
  'trips.stale': (day, time) => `Keine Live-Daten. Letzter Stand: ${day}, ${time}.`,

  // Trip
  'trip.openHint': 'Zeigt alle Halte dieser Fahrt',
  'trip.fallbackTitle': 'Fahrt',
  'trip.to': (direction) => `nach ${direction}`,
  'trip.offlineLoading': 'Verbinde dich mit dem Internet, um diese Fahrt zu laden.',
  'trip.error': 'Fahrt konnte nicht geladen werden',
  'trip.cancelled': 'Diese Fahrt fällt aus.',
  'trip.stopCancelled': 'Halt fällt aus',
  'trip.departed': 'abgefahren',
  'trip.openBoard': (name) => `Tafel für ${name} öffnen`,

  // Routes
  'routes.title': 'Planen',
  'routes.from': 'Von',
  'routes.to': 'Nach',
  'routes.fromPlaceholder': 'Wo startest du?',
  'routes.toPlaceholder': 'Wohin willst du?',
  'routes.fromRole': 'Start',
  'routes.toRole': 'Ziel',
  'routes.swap': 'Start und Ziel tauschen',
  'routes.save': 'Route zu Favoriten hinzufügen',
  'routes.unsave': 'Route aus Favoriten entfernen',
  'routes.clear': 'Start und Ziel löschen',
  'routes.searchLabel': (role) => `Haltestelle für ${role} suchen`,
  'routes.chooseStart': 'Start wählen',
  'routes.chooseDestination': 'Ziel wählen',
  'routes.idleMessage': 'Gib mindestens zwei Buchstaben einer Haltestelle ein.',
  'routes.chooseAs': (name, role) => `${name} als ${role} wählen`,
  'routes.endLabel': (title, name) => `${title} ${name}. Zum Ändern tippen.`,
  'routes.chooseEnd': (role) => `${role} wählen`,
  'routes.favoriteStops': 'Favorisierte Haltestellen',
  'routes.recentStops': 'Zuletzt gewählt',
  'routes.saved': 'Gespeicherte Routen',
  'routes.planTitle': 'Fahrt planen',
  'routes.planMessage':
    'Wähle Start und Ziel, um Verbindungen mit Zug, Bus und Straßenbahn zu sehen.',
  'routes.sameStopTitle': 'Zweimal dieselbe Haltestelle',
  'routes.sameStopMessage': 'Wähle ein anderes Ziel, um eine Route zu finden.',
  'routes.offlineLoading': 'Verbinde dich mit dem Internet, um Routen zu finden.',
  'routes.offlineStale': 'Die Routen werden aktualisiert, sobald du wieder online bist.',
  'routes.error': 'Routen konnten nicht geladen werden',
  'routes.emptyTitle': 'Keine Verbindungen gefunden',
  'routes.emptyMessage':
    'Zwischen diesen Haltestellen fährt bald nichts. Versuch eine Haltestelle in der Nähe.',
  'routes.emptyMessageAt':
    'Zu dieser Zeit fährt zwischen diesen Haltestellen nichts. Versuch eine andere Zeit oder eine Haltestelle in der Nähe.',
  'routes.leaveNow': 'Ab jetzt',
  'routes.deutschlandticket': 'Deutschlandticket',
  'routes.deutschlandticketLabel': 'Deutschlandticket-Modus ist an: Fernzüge werden ausgelassen.',
  'routes.departAt': (day, time) => `Abfahrt ${day}, ${time}`,
  'routes.arriveBy': (day, time) => `Ankunft bis ${day}, ${time}`,
  'routes.today': 'heute',
  'routes.tomorrow': 'morgen',
  'routes.timeLabel': (current) => `${current}. Zum Ändern der Zeit tippen.`,
  'routes.changeTime': 'Umsteigezeit',
  'routes.changeTimeText':
    'Zeigt nur Verbindungen, bei denen du bei jedem Umstieg mindestens so viel Zeit hast.',
  'routes.changeAny': 'Beliebig',
  'routes.limitTitle': 'Umstiege',
  'routes.limitLabel': 'Höchstzahl der Umstiege',
  'routes.limitOne': 'Höchstens 1',
  'routes.limitDirect': 'Nur direkt',
  'routes.limitOneSet': 'Höchstens 1 Umstieg',
  'routes.limitButton': (current) => `Umstiege: ${current}. Zum Ändern tippen.`,
  'routes.emptyLimitDirect':
    'Keine direkte Verbindung gefunden. Erlaube Umstiege oder versuch eine andere Zeit.',
  'routes.emptyLimitOne':
    'Keine Verbindung mit höchstens 1 Umstieg gefunden. Erlaube mehr Umstiege oder versuch eine andere Zeit.',
  'routes.sort': 'Verbindungen sortieren',
  'routes.sort.departure': 'Abfahrt',
  'routes.sort.duration': 'Kürzeste Reisezeit',
  'routes.sort.changes': 'Wenigste Umstiege',
  'routes.sortButton': (current) => `Sortiert nach: ${current}. Zum Ändern tippen.`,
  'routes.changeAtLeastLabel': (minutes) => `Mindestens ${minutes} Minuten zum Umsteigen`,
  'routes.changeAtLeast': (minutes) => `Umstieg ab ${minutes} Min.`,
  'routes.emptyMessageChange': (minutes) =>
    `Keine Verbindung lässt dir bei jedem Umstieg ${minutes} Minuten. Wähle eine kürzere Umsteigezeit.`,
  'routes.currentLocation': 'Aktueller Standort',
  'routes.currentLocationHint': 'Die nächste Haltestelle verwenden',
  'routes.locating': 'Nächste Haltestelle wird gesucht …',
  'routes.locationDenied': 'Standortzugriff wurde nicht erlaubt. Zum erneuten Fragen tippen.',
  'routes.locationBlocked': 'Standortzugriff ist aus. Zum Öffnen der Einstellungen tippen.',
  'routes.locationNoStops': 'Keine Haltestelle in Fußnähe.',
  'routes.locationError': 'Standort konnte nicht ermittelt werden. Zum erneuten Versuchen tippen.',
  'routes.nearestStop': (distance) => `nächste Haltestelle, ${distance}`,
  'routes.timeTitle': 'Wann?',
  'routes.timeModeLabel': 'Abfahrt oder Ankunft',
  'routes.depart': 'Abfahrt',
  'routes.arrive': 'Ankunft',
  'routes.date': 'Datum',
  'routes.time': 'Uhrzeit',
  'routes.now': 'Jetzt',
  'routes.earlier': 'Frühere Verbindungen',
  'routes.later': 'Spätere Verbindungen',

  // Favorites
  'favorites.linesHidden': (count) => `${count} ${plural(count, 'Linie', 'Linien')} ausgeblendet`,
  'favorites.directionsHidden': (count) =>
    `${count} ${plural(count, 'Richtung', 'Richtungen')} ausgeblendet`,
  'favorites.openBoard': (name) => `Abfahrten für ${name} öffnen`,
  'favorites.routeLabel': (from, to) => `${from} nach ${to}`,
  'favorites.openRoute': (route) => `Verbindungen von ${route} suchen`,
  'favorites.moveUp': (name) => `${name} nach oben verschieben`,
  'favorites.moveDown': (name) => `${name} nach unten verschieben`,
  'favorites.remove': (name) => `${name} aus Favoriten entfernen`,

  // Settings
  'settings.title': 'Einstellungen',
  'settings.appearance': 'Darstellung',
  'settings.themeSystem': 'System',
  'settings.themeLight': 'Hell',
  'settings.themeDark': 'Dunkel',
  'settings.skin': 'Design',
  'settings.skin.anzeiger': 'Anzeiger',
  'settings.skin.netzplan': 'Netzplan',
  'settings.skin.anzeigerText': 'Zeilen wie auf der Anzeigetafel in der Bahnhofshalle.',
  'settings.skin.netzplanText': 'Linien und Halte wie auf einem gedruckten Netzplan.',
  'settings.colors': 'Farben',
  'settings.colors.ocean': 'Ozean 1974',
  'settings.colors.blue': 'Blaue Anzeige',
  'settings.colors.trains': 'Züge 1986',
  'settings.strength': 'Farbstärke',
  'settings.strength.full': 'Kräftig',
  'settings.strength.muted': 'Gedämpft',
  'settings.fonts': 'Schrift',
  'settings.fonts.station': 'Bahnhofsschild',
  'settings.fonts.road': 'Straßenschild',
  'settings.brightness': 'Hell oder dunkel',
  'settings.skinDarkOnly': 'Anzeiger ist immer dunkel.',
  'settings.highContrast': 'Hoher Kontrast',
  'settings.highContrastText': 'Dunklere Schrift und kräftigere Ränder, in jedem Design.',
  'settings.language': 'Sprache',
  'settings.languageSystem': 'System',
  'settings.dataSources': 'Datenquellen',
  'settings.dataSourcesHafas': (networks) =>
    `Abfahrten und Routen stammen aus den Fahrplanauskünften deutscher Verkehrsverbünde — ${networks} — über die Open-Source-Bibliothek hafas-client. Die Fahrplandaten gehören diesen Verbünden und ihren Verkehrsunternehmen.`,
  'settings.dataSourcesEfa': (networks) =>
    `Haltestellen und Abfahrten rund um Stuttgart, Karlsruhe, München und Nürnberg stammen aus den EFA-Fahrplanauskünften von ${networks}.`,
  'settings.dataSourcesDb':
    'Haltestellen, die in älteren Versionen der App gespeichert wurden, können auf Daten der Deutschen Bahn AG / DB InfraGO AG aus dem Produkt „Timetables“ des DB API Marketplace zurückgreifen, lizenziert unter Creative Commons Namensnennung 4.0 (CC BY 4.0).',
  'settings.license': 'Lizenz CC BY 4.0',
  'settings.dbTerms': 'Nutzungsbedingungen der DB',
  'settings.tickets': 'Tickets',
  'settings.deutschlandticket': 'Deutschlandticket-Modus',
  'settings.deutschlandticketText':
    'Blendet ICE, IC/EC und andere Züge, in denen das Deutschlandticket nicht gilt, auf Tafeln und Routen aus. Auch die wenigen IC-Strecken, die das Ticket regional anerkennen, werden ausgeblendet.',
  'settings.location': 'Standort',
  'settings.useLocation': 'Meinen Standort verwenden',
  'settings.useLocationText':
    'Zeigt Haltestellen in deiner Nähe im Tab „Jetzt“ und lässt dich in „Planen“ dort starten, wo du bist. Wenn aus, liest die App deinen Standort nie aus.',
  'settings.locationBlocked': 'Standortzugriff ist in den Systemeinstellungen gesperrt.',
  'settings.privacy': 'Datenschutz',
  'settings.privacyText':
    'Du brauchst kein Konto. Favorisierte Haltestellen, Routen, gespeicherte Reisen, deine Haltestellen für Zuhause und Arbeit und Einstellungen werden nur auf diesem Gerät gespeichert. Um eine gespeicherte Reise zu aktualisieren, fragt die App den NextGleis-Server nach dieser Verbindung. Wenn du „In der Nähe“, „Nach Hause“ oder „Aktueller Standort“ in „Planen“ nutzt, wird dein Standort einmalig an den NextGleis-Server gesendet, um Haltestellen zu finden, und nicht gespeichert.',
  'settings.diagnostics': 'Fehlerberichte senden',
  'settings.diagnosticsText':
    'Sendet Fehlerberichte und Startzeiten, damit Probleme behoben werden können. Keine Haltestellen, Suchen, Routen oder Standorte.',
  'settings.privacyPolicy': 'Datenschutzerklärung',

  // Onboarding
  'onboarding.title': 'Willkommen bei NextGleis',
  'onboarding.subtitle': 'Live-Abfahrten für Bus, Straßenbahn und Bahn in ganz Deutschland.',
  'onboarding.boardsTitle': 'Live-Abfahrten',
  'onboarding.boardsText': 'Verspätungen, Gleiswechsel und Störungen in Echtzeit.',
  'onboarding.filterTitle': 'Nur deine Linien',
  'onboarding.filterText':
    'Blende Linien aus, die du nie nimmst, und markiere deine Haltestellen mit dem Stern.',
  'onboarding.routesTitle': 'Routen',
  'onboarding.routesText': 'Verbindungen von Tür zu Tür, mit jedem Umstieg.',
  'onboarding.locationTitle': 'Starte mit den Haltestellen in deiner Nähe',
  'onboarding.locationText':
    'NextGleis kann dir die Haltestellen in Fußnähe zeigen. Dein Standort wird nur dafür verwendet und nie gespeichert.',
  'onboarding.useLocation': 'Standort verwenden',
  'onboarding.skip': 'Später',

  // Not found
  'notFound.title': 'Nicht gefunden',
  'notFound.heading': 'Diese Seite gibt es nicht',
  'notFound.message': 'Der Link führt zu etwas, das es in NextGleis nicht gibt.',
  'notFound.home': 'Zur Startseite',
};
