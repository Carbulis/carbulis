import { randomUUID } from "node:crypto";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";

/**
 * Drafts an alert for a client. It NEVER sends or stores anything: the draft is
 * returned with status "en_attente_validation" and must be approved by a human
 * on the validation screen before any delivery (INV-4).
 */
export const draftAlertInput = z.object({
  clientId: z.string().min(1).describe("Identifiant du client concerné."),
  type: z.enum(["derive_depenses", "station_plus_avantageuse", "prix_perime", "autre"]),
  titre: z.string().min(3).max(120),
  message: z.string().min(10).max(2000).describe("Texte proposé, en français simple."),
  justification: z.string().min(10).max(1000).describe("Chiffres et sources qui justifient l'alerte."),
  outilsUtilises: z.array(z.string()).default([]).describe("Identifiants des outils dont viennent les chiffres."),
});

export const draftAlertOutput = z.object({
  draftId: z.string(),
  statut: z.literal("en_attente_validation"),
  envoye: z.literal(false),
  clientId: z.string(),
  type: draftAlertInput.shape.type,
  titre: z.string(),
  message: z.string(),
  justification: z.string(),
  outilsUtilises: z.array(z.string()),
  creeLe: z.string(),
  consigne: z.string(),
});

export type DraftAlertOutput = z.infer<typeof draftAlertOutput>;

export function draftAlert(
  input: z.infer<typeof draftAlertInput>,
  now: Date = new Date(),
  newId: () => string = randomUUID,
): DraftAlertOutput {
  return {
    draftId: newId(),
    statut: "en_attente_validation",
    envoye: false,
    clientId: input.clientId,
    type: input.type,
    titre: input.titre.trim(),
    message: input.message.trim(),
    justification: input.justification.trim(),
    outilsUtilises: input.outilsUtilises ?? [],
    creeLe: now.toISOString(),
    consigne: "Brouillon non envoyé. Il doit être validé par un humain sur l'écran de validation avant tout envoi.",
  };
}

export function createDraftAlertTool() {
  return createTool({
    id: "draft-alert",
    description:
      "Prépare le brouillon d'une alerte pour un client (dérive des dépenses, station plus avantageuse...). " +
      "N'envoie rien et n'écrit rien : le brouillon reste « en attente de validation » jusqu'à l'accord d'un humain (INV-4). " +
      "Toujours indiquer les chiffres et les outils qui justifient l'alerte.",
    inputSchema: draftAlertInput,
    outputSchema: draftAlertOutput,
    execute: async (input) => draftAlert(input),
  });
}

export const draftAlertTool = createDraftAlertTool();
