/**
 * Opening hours from the live feed (field « horaires », JSON from the ministry XML).
 *
 * What the feed gives: for each weekday, a « closed that day » flag and 0, 1 or 2 time
 * slots. What it does NOT give: temporary or permanent closures (works, end of activity).
 * So « open now » is only what the published weekly schedule says, never a guarantee.
 */

export interface OpeningStatus {
  horairesConnus: boolean;
  fermeeAujourdhui: boolean | null;
  ouverteMaintenant: boolean | null;
  creneauxAujourdhui: string[];
  automatePaiement24h: boolean;
  remarque: string;
}

type Slot = { "@ouverture"?: string; "@fermeture"?: string };
type Day = { "@id"?: string; "@ferme"?: string; horaire?: Slot | Slot[] };
type Hours = { "@automate-24-24"?: string; jour?: Day | Day[] };

const NOT_COLLECTED = "Le flux ne signale pas les fermetures temporaires ou définitives : à vérifier si la station est importante.";

/** Weekday (1 = Monday … 7 = Sunday) and minutes since midnight, in Paris time. */
export function parisClock(now: Date): { weekday: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) + 1;
  return { weekday, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

const toMinutes = (hhmm: string | undefined): number | null => {
  const m = /^(\d{1,2})[.:h](\d{2})$/.exec(hhmm?.trim() ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

const asArray = <T>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export function openingStatus(raw: unknown, automateField: unknown, now: Date): OpeningStatus {
  let hours: Hours | null = null;
  if (typeof raw === "string" && raw.trim()) {
    try {
      hours = JSON.parse(raw) as Hours;
    } catch {
      hours = null;
    }
  } else if (raw && typeof raw === "object") {
    hours = raw as Hours;
  }
  const automatePaiement24h =
    String(automateField ?? "").toLowerCase() === "oui" || hours?.["@automate-24-24"] === "1";

  const unknown = (remarque: string): OpeningStatus => ({
    horairesConnus: false,
    fermeeAujourdhui: null,
    ouverteMaintenant: null,
    creneauxAujourdhui: [],
    automatePaiement24h,
    remarque,
  });

  const days = asArray(hours?.jour);
  if (days.length === 0) return unknown(`Horaires non publiés : impossible de dire si la station est ouverte. ${NOT_COLLECTED}`);

  const { weekday, minutes } = parisClock(now);
  const today = days.find((d) => Number(d["@id"]) === weekday);
  if (!today) return unknown(`Horaires du jour non publiés. ${NOT_COLLECTED}`);

  if (today["@ferme"] === "1" && automatePaiement24h) {
    return {
      horairesConnus: true,
      fermeeAujourdhui: true,
      ouverteMaintenant: null,
      creneauxAujourdhui: [],
      automatePaiement24h,
      remarque:
        "Indiquée fermée ce jour, mais un automate de paiement 24 h/24 est déclaré : le plein par carte est peut-être possible, " +
        `sans personnel. À confirmer avant de recommander. ${NOT_COLLECTED}`,
    };
  }

  if (today["@ferme"] === "1") {
    return {
      horairesConnus: true,
      fermeeAujourdhui: true,
      ouverteMaintenant: false,
      creneauxAujourdhui: [],
      automatePaiement24h,
      remarque: `Fermée ce jour selon les horaires publiés. ${NOT_COLLECTED}`,
    };
  }

  const slots = asArray(today.horaire)
    .map((s) => ({ from: toMinutes(s["@ouverture"]), to: toMinutes(s["@fermeture"]), label: `${s["@ouverture"]}-${s["@fermeture"]}` }))
    .filter((s): s is { from: number; to: number; label: string } => s.from !== null && s.to !== null);

  if (slots.length === 0) {
    return {
      horairesConnus: true,
      fermeeAujourdhui: false,
      ouverteMaintenant: null,
      creneauxAujourdhui: [],
      automatePaiement24h,
      remarque: `Ouverte ce jour, sans heures précisées. ${NOT_COLLECTED}`,
    };
  }

  const inSlot = (s: { from: number; to: number }) =>
    s.from === s.to ? true // 00.00-00.00: the whole day
      : s.from < s.to ? minutes >= s.from && minutes < s.to
      : minutes >= s.from || minutes < s.to; // closes after midnight
  const open = slots.some(inSlot);
  return {
    horairesConnus: true,
    fermeeAujourdhui: false,
    ouverteMaintenant: open,
    creneauxAujourdhui: slots.map((s) => s.label),
    automatePaiement24h,
    remarque: `${open ? "Ouverte" : "Fermée"} à cette heure selon les horaires publiés. ${NOT_COLLECTED}`,
  };
}
