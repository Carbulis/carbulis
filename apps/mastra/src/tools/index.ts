import { draftAlertTool } from "./draft-alert.js";
import { findNearbyStationsTool } from "./find-nearby-stations.js";
import { geocodeAddressTool } from "./geocode-address.js";
import { getLivePricesTool } from "./get-live-prices.js";
import { readForecastsTool } from "./read-forecasts.js";
import { runReadOnlySqlTool } from "./run-read-only-sql.js";

export * from "./draft-alert.js";
export * from "./find-nearby-stations.js";
export * from "./geocode-address.js";
export * from "./get-live-prices.js";
export * from "./read-forecasts.js";
export * from "./run-read-only-sql.js";

/** All Carbulis tools, keyed by id, ready to be given to the agents. */
export const carbulisTools = {
  [runReadOnlySqlTool.id]: runReadOnlySqlTool,
  [getLivePricesTool.id]: getLivePricesTool,
  [geocodeAddressTool.id]: geocodeAddressTool,
  [findNearbyStationsTool.id]: findNearbyStationsTool,
  [readForecastsTool.id]: readForecastsTool,
  [draftAlertTool.id]: draftAlertTool,
};
