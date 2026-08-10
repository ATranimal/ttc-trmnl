// Edit this file to configure which TTC stops to display.
// stopId: the numeric stop ID used by the umoiq feed (NOT the TTC website
//         stop number — the two numbering schemes differ!). Resolve yours via
//         the route config, e.g.:
//           https://webservices.umoiq.com/service/publicJSONFeed?command=routeConfig&a=ttc&r=63
// label:  a short human-readable name shown on the TRMNL screen
//
// Stops at College & Ossington — day and night routes (63/363, 506/306)
// share the same stop IDs:
module.exports = {
  stops: [
    { stopId: '5956', label: 'Ossington NB @ College' },
    { stopId: '5957', label: 'Ossington SB @ College' },
    { stopId: '839', label: 'College EB @ Ossington' },
    { stopId: '840', label: 'College WB @ Ossington' },
  ],
};
