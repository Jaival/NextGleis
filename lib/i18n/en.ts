// English strings. The German catalog (de.ts) is typed against this one, so a
// key added here without a translation fails the typecheck.
//
// Strings that take values are functions; everything else is plain text.

function plural(count: number, one: string, other: string): string {
  return count === 1 ? one : other;
}

export const en = {
  // Tabs
  'tabs.now': 'Now',
  'tabs.plan': 'Plan',
  'tabs.trips': 'Trips',

  // Shared
  'common.offline': "You're offline",
  'common.pullToRetry': 'Pull down to refresh and try again.',
  'common.cancel': 'Cancel',
  'common.done': 'Done',
  'common.minutes': (minutes: number) => `${minutes} min`,
  'common.duration': (hours: number, minutes: number) =>
    hours === 0 ? `${minutes} min` : minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`,
  'common.distance': (metres: number) =>
    metres < 1000 ? `${metres} m` : `${(metres / 1000).toFixed(1)} km`,

  // Platform and countdown
  'platform.label': 'Platform',
  'countdown.now': 'now',
  'countdown.label': (minutes: number) => `in ${minutes} ${plural(minutes, 'minute', 'minutes')}`,
  'countdown.short': (minutes: number) => `in ${minutes} min`,

  // Column heads of the Anzeiger tables
  'column.time': 'Time',
  'column.line': 'Line',
  'column.to': 'To',
  'column.from': 'From',
  'column.stop': 'Stop',
  'column.platform': 'Platf.',

  // Errors
  'error.title': 'Something went wrong',
  'error.message': 'The app hit an error. Your favorites are safe.',
  'error.retry': 'Try again',

  // Home
  'home.whereTo': 'Where to?',
  'home.nextTrip': (day: string) => `Next trip, ${day}`,
  'home.stations': 'Stations',
  'home.routes': 'Routes',
  'home.noStations': 'No stations yet',
  'home.noStationsMessage':
    'Search for a stop above and star it to get one-tap access to its board.',
  'home.noRoutes': 'No routes yet',
  'home.noRoutesMessage': 'Find a route in the Plan tab and tap the star to save it here.',

  // Home and Work
  'places.title': 'My places',
  'places.text':
    'With a home stop, Now shows your next connection home from the stop nearest to you. When you are at home, it shows the way to work. This needs your location.',
  'places.home': 'Home',
  'places.work': 'Work',
  'places.homeChoose': 'Choose your home stop',
  'places.workChoose': 'Choose your stop for work',
  'places.notSet': 'Not set',
  'places.remove': 'Remove',
  'places.removeLabel': (place: string) => `Remove the stop for ${place}`,
  'places.homeGo': 'Take me home',
  'places.workGo': 'Take me to work',
  'places.homeArrive': (time: string) => `Take me home, arrive ${time}`,
  'places.workArrive': (time: string) => `Take me to work, arrive ${time}`,

  // Nearby
  'nearby.title': 'Nearby',
  'nearby.askTitle': 'See the stops around you',
  'nearby.askMessage': 'Allow location access and NextGleis lists the stops within a short walk.',
  'nearby.askButton': 'Use my location',
  'nearby.deniedTitle': 'Location access is off',
  'nearby.deniedMessage': 'Turn it on in your system settings to see the stops near you.',
  'nearby.openSettings': 'Open settings',
  'nearby.error': 'Could not find stops near you.',
  'nearby.retry': 'Try again',
  'nearby.empty': 'No stops within a short walk.',
  'nearby.itemLabel': (name: string, distance: string) =>
    `View departures for ${name}, ${distance} away`,

  // Search
  'search.placeholder': 'Stop or station, e.g. Frankfurt Hbf',
  'search.label': 'Stop or station search',
  'search.clear': 'Clear search',
  'search.idleTitle': 'Find a stop',
  'search.idleMessage':
    'Type at least two letters of a stop or station name to see its departures.',
  'search.offlineMessage': 'Connect to the internet to search for stops.',
  'search.errorTitle': 'Something went wrong',
  'search.errorMessage': 'Could not load results. Check your connection and try again.',
  'search.noMatches': 'No matches',
  'search.noMatchesMessage': (query: string) =>
    `Nothing matched "${query}". Try a different spelling.`,
  'search.itemLabel': (name: string) => `View departures for ${name}`,

  // Board
  'board.fallbackTitle': 'Station',
  'board.addFavorite': (name: string) => `Add ${name} to favorites`,
  'board.removeFavorite': (name: string) => `Remove ${name} from favorites`,
  'board.showLine': (line: string) => `Show line ${line}`,
  'board.hideLine': (line: string) => `Hide line ${line}`,
  'board.offlineLoading': 'Connect to the internet to load this board.',
  'board.offlineStale': "Departures will update once you're back online.",
  'board.offlineStaleArrivals': "Arrivals will update once you're back online.",
  'board.error': 'Could not load this board',
  'board.filteredTitle': 'Everything is filtered out',
  'board.filteredMessage': 'Tap a line above to bring its departures back.',
  'board.filteredDirectionsMessage': 'Long-press a line above to show its directions again.',
  'board.emptyTitle': 'Nothing scheduled',
  'board.emptyMessage': 'No departures from this stop in the next couple of hours.',
  'board.emptyMessageArrivals': 'No arrivals at this stop in the next couple of hours.',
  'board.arrivalsUnavailableTitle': 'Arrivals not available',
  'board.arrivalsUnavailableMessage': "Arrival boards aren't available for this station.",
  'board.disruptions': (count: number) =>
    `${count} ${plural(count, 'disruption notice', 'disruption notices')}`,
  'board.showNotices': 'Show disruption notices',
  'board.hideNotices': 'Hide disruption notices',
  'board.loading': 'Loading departures',
  'board.loadingArrivals': 'Loading arrivals',
  'board.departures': 'Departures',
  'board.arrivals': 'Arrivals',
  'board.modeLabel': 'Departures or arrivals',
  'board.laterDepartures': 'Later departures',
  'board.laterArrivals': 'Later arrivals',
  'board.showTimes': (line: string, place: string) => `Show every time of ${line} ${place}`,
  'board.hideTimes': (line: string, place: string) => `Hide the times of ${line} ${place}`,
  'board.chooseDirections': (line: string) => `Choose directions for ${line}`,
  'board.directionsMessage': 'Show departures towards:',
  'board.showAll': 'Show all',
  'board.longDistanceHidden': (count: number) =>
    `${count} long-distance ${plural(count, 'train', 'trains')} hidden (Deutschlandticket mode)`,

  // Departures and journeys
  'departure.unknownDirection': 'Unknown direction',
  'departure.unknownOrigin': 'Unknown origin',
  'departure.unlabelledLine': 'Unlabelled line',
  'departure.platform': (platform: string) => `Platform ${platform}`,
  'departure.platformShort': (platform: string) => `Pl. ${platform}`,
  'departure.platformMoved': (planned: string, platform: string) => `Pl. ${planned} → ${platform}`,
  'departure.platformChanged': (platform: string, planned: string) =>
    `platform changed to ${platform}, was ${planned}`,
  'departure.to': (direction: string) => `to ${direction}`,
  'departure.from': (origin: string) => `from ${origin}`,
  'departure.departs': (time: string) => `departs ${time}`,
  'departure.arrives': (time: string) => `arrives ${time}`,
  'departure.delayedBy': (minutes: number) => `delayed ${minutes} minutes`,
  'status.onTime': 'On time',
  'status.cancelled': 'Cancelled',
  'status.skipsStop': (stop: string) => `Does not stop at ${stop}`,
  'status.delayed': (minutes: number) => `+${minutes} min`,

  'service.db': 'DB',
  'service.rail': 'Train',
  'service.transit': 'Local',
  'service.dbDescription': 'Deutsche Bahn train',
  'service.railDescription': 'train',
  'service.transitDescription': 'local public transport',

  'journey.direct': 'Direct',
  'journey.changes': (count: number) => `${count} ${plural(count, 'change', 'changes')}`,
  'journey.walk': (minutes: number, place: string | null) =>
    place ? `Walk ${minutes} min to ${place}` : `Walk ${minutes} min`,
  'journey.change': (place: string | null) => (place ? `Change to ${place}` : 'Change'),
  'journey.summary': (departure: string, arrival: string) =>
    `Departs ${departure}, arrives ${arrival}`,
  'journey.departureDelayed': (minutes: number) => `departure delayed ${minutes} minutes`,
  'journey.then': ', then ',
  'journey.hasNotices': 'has disruption notices',
  'journey.exit': 'Exit',
  'journey.now': 'Now',
  'journey.openHint': 'Shows every change and platform of this connection',
  'journey.title': 'Connection',
  'journey.changeAt': (station: string) => `Change at ${station}`,
  'journey.changeTime': (minutes: number) => `${minutes} min to change`,
  'journey.platformChange': (from: string, to: string) => `Platform ${from} → Platform ${to}`,
  'journey.samePlatform': (platform: string) => `Same platform (${platform})`,
  'journey.nextPlatform': (platform: string) => `Continues from platform ${platform}`,
  'journey.tight': 'Tight connection',
  'journey.missed': 'This connection will probably be missed',
  'journey.findOther': 'Find another connection',
  'journey.missedRide': 'I missed this one',
  'journey.nextOption': 'Show the next option',
  'journey.replaceTitle': 'Replace the old trip?',
  'journey.replaceMessage': (trip: string, day: string, time: string) =>
    `${trip}, ${day} at ${time}, is still in Trips.`,
  'journey.replaceReminder': 'Its reminder goes too.',
  'journey.replace': 'Replace',
  'journey.keepBoth': 'Keep both',
  'journey.goneTitle': 'Connection not available',
  'journey.goneMessage': 'It may have left already. Go back and search again.',

  'journey.save': 'Save this connection',
  'journey.unsave': 'Remove this connection from Trips',
  'journey.saveShort': 'Save trip',
  'journey.saved': 'Saved',
  'journey.shareShort': 'Share',
  'journey.share': 'Share this connection',

  // Reminder to leave
  'remind.title': 'Reminder to leave',
  'remind.short': 'Remind me',
  'remind.open': 'Set a reminder to leave',
  'remind.change': (time: string) => `Reminder at ${time}. Change it`,
  'remind.at': (time: string) => `reminder at ${time}`,
  'remind.before': 'Before departure',
  'remind.beforeLabel': (minutes: number) => `${minutes} minutes before departure`,
  'remind.ownTime': 'Own time',
  'remind.pickTime': 'Choose',
  'remind.set': (day: string, time: string, duration: string) =>
    `Rings ${day} at ${time}, ${duration} before departure`,
  'remind.none': 'No reminder set',
  'remind.past': 'That time has already passed',
  'remind.delay':
    'If the train is delayed later on, the reminder moves only while the app is open.',
  'remind.remove': 'Remove',
  'remind.removeLabel': 'Remove the reminder',
  'remind.denied': 'Notifications are off for NextGleis, so it cannot remind you.',
  'remind.inexact': 'Allow exact alarms, or Android may ring up to an hour late.',
  'remind.allow': 'Allow',
  'remind.leave': (service: string) => `Time to leave: ${service}`,
  'remind.cancelled': (service: string) => `Cancelled: ${service}`,

  // Saved trips
  'trips.title': 'Trips',
  'trips.emptyTitle': 'No saved trips',
  'trips.emptyMessage':
    'Open a connection in Plan and tap “Save trip”. It stays here with its date, times and platforms.',
  'trips.ends': (from: string, to: string) => `${from} → ${to}`,
  'trips.stale': (day: string, time: string) => `No live data. Last update: ${day}, ${time}.`,

  // Trip
  'trip.openHint': 'Shows every stop of this service',
  'trip.fallbackTitle': 'Trip',
  'trip.to': (direction: string) => `to ${direction}`,
  'trip.offlineLoading': 'Connect to the internet to load this trip.',
  'trip.error': 'Could not load this trip',
  'trip.cancelled': 'This service is cancelled.',
  'trip.stopCancelled': 'Stop cancelled',
  'trip.departed': 'departed',
  'trip.openBoard': (name: string) => `Open the board for ${name}`,

  // Routes
  'routes.title': 'Plan',
  'routes.from': 'From',
  'routes.to': 'To',
  'routes.fromPlaceholder': 'Where are you starting?',
  'routes.toPlaceholder': 'Where are you going?',
  'routes.fromRole': 'start',
  'routes.toRole': 'destination',
  'routes.swap': 'Swap start and destination',
  'routes.save': 'Save route to favorites',
  'routes.unsave': 'Remove route from favorites',
  'routes.clear': 'Clear start and destination',
  'routes.searchLabel': (role: string) => `Search for the ${role} stop`,
  'routes.chooseStart': 'Choose a start',
  'routes.chooseDestination': 'Choose a destination',
  'routes.idleMessage': 'Type at least two letters of a stop or station name.',
  'routes.chooseAs': (name: string, role: string) => `Choose ${name} as ${role}`,
  'routes.endLabel': (title: string, name: string) => `${title} ${name}. Tap to change.`,
  'routes.chooseEnd': (role: string) => `Choose ${role}`,
  'routes.favoriteStops': 'Favorite stops',
  'routes.recentStops': 'Recent stops',
  'routes.saved': 'Saved routes',
  'routes.planTitle': 'Plan a trip',
  'routes.planMessage':
    "Choose where you start and where you're going to see connections by train, bus, and tram.",
  'routes.sameStopTitle': 'Same stop twice',
  'routes.sameStopMessage': 'Pick a different destination to find a route.',
  'routes.offlineLoading': 'Connect to the internet to find routes.',
  'routes.offlineStale': "Routes will update once you're back online.",
  'routes.error': 'Could not find routes',
  'routes.emptyTitle': 'No connections found',
  'routes.emptyMessage': 'Nothing runs between these stops soon. Try a stop nearby.',
  'routes.emptyMessageAt':
    'Nothing runs between these stops around that time. Try another time or a stop nearby.',
  'routes.leaveNow': 'Leave now',
  'routes.deutschlandticket': 'Deutschlandticket',
  'routes.deutschlandticketLabel':
    'Deutschlandticket mode is on: long-distance trains are left out.',
  'routes.departAt': (day: string, time: string) => `Depart ${day}, ${time}`,
  'routes.arriveBy': (day: string, time: string) => `Arrive by ${day}, ${time}`,
  'routes.today': 'today',
  'routes.tomorrow': 'tomorrow',
  'routes.timeLabel': (current: string) => `${current}. Tap to change the time.`,
  'routes.changeTime': 'Time to change trains',
  'routes.changeTimeText':
    'Shows only connections that give you at least this much time at every change.',
  'routes.changeAny': 'Any',
  'routes.limitTitle': 'Changes',
  'routes.limitLabel': 'Most changes',
  'routes.limitOne': 'At most 1',
  'routes.limitDirect': 'Direct only',
  'routes.limitOneSet': 'At most 1 change',
  'routes.limitButton': (current: string) => `Changes: ${current}. Tap to change.`,
  'routes.emptyLimitDirect': 'No direct connection found. Allow changes, or try another time.',
  'routes.emptyLimitOne':
    'No connection with at most 1 change found. Allow more changes, or try another time.',
  'routes.sort': 'Sort connections',
  'routes.sort.departure': 'Departure',
  'routes.sort.duration': 'Shortest travel time',
  'routes.sort.changes': 'Fewest changes',
  'routes.sortButton': (current: string) => `Sorted by: ${current}. Tap to change.`,
  'routes.changeAtLeastLabel': (minutes: number) => `At least ${minutes} minutes to change trains`,
  'routes.changeAtLeast': (minutes: number) => `${minutes}+ min to change`,
  'routes.emptyMessageChange': (minutes: number) =>
    `Nothing gives you ${minutes} minutes at every change. Try a shorter change time.`,
  'routes.currentLocation': 'Current location',
  'routes.currentLocationHint': 'Use the stop nearest to you',
  'routes.locating': 'Finding the nearest stop…',
  'routes.locationDenied': 'Location access was not allowed. Tap to ask again.',
  'routes.locationBlocked': 'Location access is off. Tap to open settings.',
  'routes.locationNoStops': 'No stop within a short walk.',
  'routes.locationError': 'Could not find your location. Tap to try again.',
  'routes.nearestStop': (distance: string) => `nearest stop, ${distance}`,
  'routes.timeTitle': 'When?',
  'routes.timeModeLabel': 'Depart at or arrive by',
  'routes.depart': 'Depart at',
  'routes.arrive': 'Arrive by',
  'routes.date': 'Date',
  'routes.time': 'Time',
  'routes.now': 'Now',
  'routes.earlier': 'Earlier connections',
  'routes.later': 'Later connections',

  // Favorites
  'favorites.linesHidden': (count: number) => `${count} ${plural(count, 'line', 'lines')} hidden`,
  'favorites.directionsHidden': (count: number) =>
    `${count} ${plural(count, 'direction', 'directions')} hidden`,
  'favorites.openBoard': (name: string) => `Open departure board for ${name}`,
  'favorites.routeLabel': (from: string, to: string) => `${from} to ${to}`,
  'favorites.openRoute': (route: string) => `Find routes from ${route}`,
  'favorites.moveUp': (name: string) => `Move ${name} up`,
  'favorites.moveDown': (name: string) => `Move ${name} down`,
  'favorites.remove': (name: string) => `Remove ${name} from favorites`,

  // Settings
  'settings.title': 'Settings',
  'settings.appearance': 'Appearance',
  'settings.themeSystem': 'System',
  'settings.themeLight': 'Light',
  'settings.themeDark': 'Dark',
  'settings.skin': 'Design',
  'settings.skin.anzeiger': 'Anzeiger',
  'settings.skin.netzplan': 'Netzplan',
  'settings.skin.anzeigerText': 'Rows on a board, like the display in a station hall.',
  'settings.skin.netzplanText': 'Lines and stops, like a printed network map.',
  'settings.colors': 'Colours',
  'settings.colors.ocean': 'Ocean 1974',
  'settings.colors.blue': 'Blue display',
  'settings.colors.trains': 'Trains 1986',
  'settings.strength': 'Colour strength',
  'settings.strength.full': 'Full',
  'settings.strength.muted': 'Muted',
  'settings.fonts': 'Font',
  'settings.fonts.station': 'Station sign',
  'settings.fonts.road': 'Road sign',
  'settings.brightness': 'Light or dark',
  'settings.skinDarkOnly': 'Anzeiger is always dark.',
  'settings.highContrast': 'High contrast',
  'settings.highContrastText': 'Darker text and stronger borders, in any design.',
  'settings.language': 'Language',
  'settings.languageSystem': 'System',
  'settings.dataSources': 'Data sources',
  'settings.dataSourcesHafas': (networks: string) =>
    `Departures and routes come from the journey planners of German transport networks — ${networks} — through the open-source hafas-client library. The timetable data belongs to those networks and their operators.`,
  'settings.dataSourcesEfa': (networks: string) =>
    `Stops and departures around Stuttgart, Karlsruhe, Munich and Nuremberg come from the EFA journey planners of ${networks}.`,
  'settings.dataSourcesDb':
    'Stations saved in earlier versions of the app may fall back to data from Deutsche Bahn AG / DB InfraGO AG via the DB API Marketplace "Timetables" product, licensed under Creative Commons Attribution 4.0 (CC BY 4.0).',
  'settings.license': 'CC BY 4.0 license',
  'settings.dbTerms': 'DB terms of use',
  'settings.privacy': 'Privacy',
  'settings.tickets': 'Tickets',
  'settings.deutschlandticket': 'Deutschlandticket mode',
  'settings.deutschlandticketText':
    "Leaves ICE, IC/EC and other trains the Deutschlandticket doesn't cover out of boards and routes. A few IC routes that accept the ticket regionally are hidden too.",
  'settings.location': 'Location',
  'settings.useLocation': 'Use my location',
  'settings.useLocationText':
    'Shows stops near you in the Now tab and lets Plan start from where you are. When off, the app never reads your position.',
  'settings.locationBlocked': 'Location access is blocked in your system settings.',
  'settings.privacyText':
    'No account is required. Favorite stations, favorite routes, saved trips, your home and work stops, and preferences are stored only on this device. To update a saved trip, the app asks the NextGleis server for that connection. If you use "Nearby", "Take me home" or "Current location" in Plan, your location is sent to the NextGleis server once to find stops and is not stored.',
  'settings.diagnostics': 'Send error reports',
  'settings.diagnosticsText':
    'Sends error reports and start-up times to help fix problems. No stops, searches, routes or location.',
  'settings.privacyPolicy': 'Privacy policy',

  // Onboarding
  'onboarding.title': 'Welcome to NextGleis',
  'onboarding.subtitle': 'Live departures for buses, trams and trains across Germany.',
  'onboarding.boardsTitle': 'Live boards',
  'onboarding.boardsText': 'Delays, platform changes and disruptions as they happen.',
  'onboarding.filterTitle': 'Only your lines',
  'onboarding.filterText': 'Hide the lines you never take and star the stops you use.',
  'onboarding.routesTitle': 'Routes',
  'onboarding.routesText': 'Connections from door to door, with every change.',
  'onboarding.locationTitle': 'Start with the stops near you',
  'onboarding.locationText':
    'NextGleis can show the stops within a short walk. Your location is only used for that and is never stored.',
  'onboarding.useLocation': 'Use my location',
  'onboarding.skip': 'Not now',

  // Not found
  'notFound.title': 'Not found',
  'notFound.heading': "This screen doesn't exist",
  'notFound.message': "The link you followed points somewhere NextGleis doesn't have.",
  'notFound.home': 'Go to the home screen',
};

export type Messages = typeof en;
