"""
DATACarbu - chargement de la base (rejouable, sans doublons), conforme au MCD du groupe.

Étapes :
  1. référentiel INSEE (régions, départements, communes, arrondissements, communes déléguées)
  2. populations légales INSEE
  3. base officielle des codes postaux (La Poste)
  4. XML du ministère : stations, services, horaires, fermetures, prix, ruptures
  5. rattachement de chaque station à sa commune

Chaque fichier lu = une ligne dans COLLECTE ; chaque ligne refusée = une ligne dans REJET_CHARGEMENT.

Usage :
  pip install psycopg2-binary pandas openpyxl lxml
  python charger_donnees.py --dsn "dbname=datacarbu" \
      --regions v_region_2026.csv --departements v_departement_2026.csv --communes v_commune_2026.csv \
      --population populations_reference_INSEE_2023.xlsx --codes-postaux 019HexaSmal.csv \
      --xml PrixCarburants_annuel_2026.xml --date-max 2026-07-01
"""
import argparse
import io
import json
import os
import re
import unicodedata
import zipfile
from datetime import datetime

import pandas as pd
import psycopg2
from psycopg2.extras import execute_values
from lxml import etree

ANNEE_POPULATION = 2023   # date de référence statistique du fichier INSEE fourni
BATCH = 5000
DATE_MAX = None           # ex. 2026-07-01 : ne garder que le 1er semestre


# ------------------------------------------------------------------ OUTILS
def norm(txt):
    """Minuscules, sans accents ni ponctuation, pour comparer des noms de communes."""
    if txt is None or (isinstance(txt, float) and pd.isna(txt)):
        return ""
    txt = unicodedata.normalize("NFKD", str(txt)).encode("ascii", "ignore").decode().lower()
    txt = re.sub(r"\bst\b", "saint", txt)
    txt = re.sub(r"\bste\b", "sainte", txt)
    txt = re.sub(r"cedex.*$", "", txt)
    return re.sub(r"[^a-z0-9]", "", txt)


def lire_csv(chemin):
    brut = open(chemin, "rb").read()
    try:
        texte = brut.decode("utf-8-sig")
    except UnicodeDecodeError:
        texte = brut.decode("latin-1")                    # base La Poste : ISO-8859-1
    lignes = texte.splitlines()
    # Export COG défectueux : chaque ligne entourée de guillemets, guillemets internes doublés
    if lignes and lignes[0].startswith('"') and '""' in lignes[0]:
        lignes = [l[1:-1].replace('""', '"') if l.startswith('"') and l.endswith('"') else l for l in lignes]
    sep = ";" if lignes[0].count(";") > lignes[0].count(",") else ","
    df = pd.read_csv(io.StringIO("\n".join(lignes)), sep=sep, dtype=str, keep_default_na=False, na_values=[""])
    df.columns = [c.lstrip("#").strip() for c in df.columns]
    return df.where(df.notna(), None)


def v(x):
    return None if x is None or (isinstance(x, float) and pd.isna(x)) else x


class Collecte:
    """Trace une lecture de fichier (ou un appel API) dans COLLECTE et ses rejets dans REJET_CHARGEMENT."""

    def __init__(self, cur, code_source, requete):
        self.cur, self.recus, self.inseres, self.rejets = cur, 0, 0, []
        cur.execute("""INSERT INTO collecte (id_source, requete)
                       SELECT id_source, %s FROM source_donnees WHERE code_source = %s RETURNING id_collecte""",
                    (os.path.basename(requete), code_source))
        self.id = cur.fetchone()[0]

    def rejeter(self, table, motif, donnees):
        self.rejets.append((self.id, table, motif[:200], json.dumps(donnees, ensure_ascii=False, default=str)))
        if len(self.rejets) >= BATCH:
            self.vider_rejets()

    def vider_rejets(self):
        if self.rejets:
            execute_values(self.cur, "INSERT INTO rejet_chargement (id_collecte, table_cible, motif, donnees_brutes) VALUES %s",
                           self.rejets)
            self.nb_rejets = getattr(self, "nb_rejets", 0) + len(self.rejets)
            self.rejets = []

    def fermer(self, message=None, statut=None):
        self.vider_rejets()
        nb_rej = getattr(self, "nb_rejets", 0)
        statut = statut or ("succes" if nb_rej == 0 else "partiel")
        self.cur.execute("""UPDATE collecte SET date_heure_fin = now(), statut = %s, nb_recus = %s, nb_inseres = %s,
                            nb_rejetes = %s, message_erreur = %s WHERE id_collecte = %s""",
                         (statut, self.recus, self.inseres, nb_rej, message, self.id))
        return nb_rej


# ------------------------------------------------------------------ 1. RÉFÉRENTIEL INSEE
def charger_geo(cur, f_reg, f_dep, f_com):
    col = Collecte(cur, "INSEE_COG", f_com)
    reg = lire_csv(f_reg)
    execute_values(cur, """INSERT INTO region VALUES %s ON CONFLICT (code_region) DO UPDATE SET
        libelle = EXCLUDED.libelle, ncc = EXCLUDED.ncc, nccenr = EXCLUDED.nccenr, tncc = EXCLUDED.tncc""",
                   [(r.REG, r.LIBELLE, r.NCC, r.NCCENR, r.TNCC) for r in reg.itertuples()])
    dep = lire_csv(f_dep)
    execute_values(cur, """INSERT INTO departement VALUES %s ON CONFLICT (code_departement) DO UPDATE SET
        libelle = EXCLUDED.libelle, ncc = EXCLUDED.ncc, nccenr = EXCLUDED.nccenr, tncc = EXCLUDED.tncc,
        code_region = EXCLUDED.code_region""",
                   [(r.DEP, r.LIBELLE, r.NCC, r.NCCENR, r.TNCC, r.REG) for r in dep.itertuples()])
    com = lire_csv(f_com)
    col.recus = len(com)
    up = """ON CONFLICT (code_insee) DO UPDATE SET type_commune = EXCLUDED.type_commune, libelle = EXCLUDED.libelle,
            ncc = EXCLUDED.ncc, nccenr = EXCLUDED.nccenr, tncc = EXCLUDED.tncc, code_arrondissement = EXCLUDED.code_arrondissement,
            code_canton = EXCLUDED.code_canton, code_departement = EXCLUDED.code_departement,
            code_insee_parent = EXCLUDED.code_insee_parent"""
    coms = [(r.COM, "COM", r.LIBELLE, r.NCC, r.NCCENR, r.TNCC, v(r.ARR), v(r.CAN), r.DEP, None)
            for r in com.itertuples() if r.TYPECOM == "COM"]
    execute_values(cur, "INSERT INTO commune VALUES %s " + up, coms, page_size=BATCH)
    # les ARM (arrondissements de Paris, Lyon, Marseille) après leur commune parente
    arms = [(r.COM, "ARM", r.LIBELLE, r.NCC, r.NCCENR, r.TNCC, v(r.ARR), v(r.CAN),
             r.DEP if v(r.DEP) else r.COM[:2], r.COMPARENT) for r in com.itertuples() if r.TYPECOM == "ARM"]
    execute_values(cur, "INSERT INTO commune VALUES %s " + up, arms)
    deleg = [(r.TYPECOM, r.COM, r.LIBELLE, r.NCC, r.NCCENR, r.TNCC, r.COMPARENT)
             for r in com.itertuples() if r.TYPECOM in ("COMD", "COMA")]
    execute_values(cur, """INSERT INTO commune_deleguee VALUES %s ON CONFLICT (type_commune, code_insee) DO UPDATE SET
        libelle = EXCLUDED.libelle, code_insee_rattachement = EXCLUDED.code_insee_rattachement""", deleg)
    col.inseres = len(coms) + len(arms) + len(deleg)
    col.fermer()
    print(f"Référentiel : {len(reg)} régions, {len(dep)} départements, {len(coms)} communes, "
          f"{len(arms)} arrondissements, {len(deleg)} communes déléguées ou associées")


# ------------------------------------------------------------------ 2. POPULATIONS
def charger_population(cur, f_pop):
    col = Collecte(cur, "INSEE_POPULATION", f_pop)
    brut = pd.read_excel(f_pop, sheet_name="Communes", header=None, dtype=str)
    i = brut.index[brut[0] == "Code région"][0]               # en-tête après 7 lignes de titre
    pop = brut.iloc[i + 1:].copy()
    pop.columns = brut.iloc[i]
    cur.execute("SELECT code_insee FROM commune")
    connues = {r[0] for r in cur.fetchall()}
    cur.execute("INSERT INTO millesime VALUES (%s) ON CONFLICT DO NOTHING", (ANNEE_POPULATION,))
    lignes = []
    for _, r in pop.iterrows():
        dep, c3 = str(r["Code département"]).strip(), str(r["Code commune"]).strip().zfill(3)
        code = (dep if len(dep) == 2 else dep[:2]) + c3      # outre-mer : 971 + 101 -> 97101
        col.recus += 1
        if code not in connues:
            col.rejeter("recenser", "commune absente du référentiel 2026", {"code": code, "nom": r["Nom de la commune"]})
            continue
        lignes.append((code, ANNEE_POPULATION, int(float(r["Population municipale"])),
                       int(float(r["Population comptée à part"]))))
    execute_values(cur, """INSERT INTO recenser VALUES %s ON CONFLICT (code_insee, annee_reference) DO UPDATE SET
        population_municipale = EXCLUDED.population_municipale,
        population_comptee_a_part = EXCLUDED.population_comptee_a_part""", lignes, page_size=BATCH)
    col.inseres = len(lignes)
    rej = col.fermer()
    print(f"Population {ANNEE_POPULATION} : {len(lignes)} communes ou arrondissements, {rej} rejets")


# ------------------------------------------------------------------ 3. CODES POSTAUX
def charger_codes_postaux(cur, f_cp):
    col = Collecte(cur, "LAPOSTE_CP", f_cp)
    lp = lire_csv(f_cp)
    cur.execute("SELECT code_insee FROM commune")
    connues = {r[0] for r in cur.fetchall()}
    cur.execute("SELECT code_insee, code_insee_rattachement FROM commune_deleguee")
    deleguees = dict(cur.fetchall())
    col.recus = len(lp)
    lignes, cps = [], set()
    for r in lp.itertuples():
        code = r.Code_commune_INSEE
        if code not in connues and code in deleguees:          # ancienne commune -> commune nouvelle
            code = deleguees[code]
        if code not in connues:
            col.rejeter("desserte_postale", "code INSEE inconnu du référentiel 2026", r._asdict())
            continue
        cps.add(r.Code_postal)
        lignes.append((getattr(r, 'Libellé_d_acheminement'), v(r.Ligne_5), code, r.Code_postal))
    execute_values(cur, "INSERT INTO code_postal VALUES %s ON CONFLICT DO NOTHING", [(c,) for c in cps])
    res = execute_values(cur, """INSERT INTO desserte_postale (libelle_acheminement, ligne_5, code_insee, code_postal)
        VALUES %s ON CONFLICT ON CONSTRAINT uq_desserte DO NOTHING RETURNING 1""", lignes, page_size=BATCH, fetch=True)
    col.inseres = len(res)
    rej = col.fermer()
    print(f"Codes postaux : {len(cps)} codes, {len(res)} dessertes insérées, {rej} rejets")


# ------------------------------------------------------------------ 4. XML DU MINISTÈRE
def parse_date(txt):
    """None pour une date vide ou invalide (ex. '0216-03-02' dans les ruptures)."""
    if not txt:
        return None
    try:
        d = datetime.fromisoformat(txt.strip().replace("T", " ")[:19])
    except ValueError:
        return None
    return d if 1990 <= d.year <= 2100 else None    # 1970-01-01 = date par défaut, invalide


def parse_coord(txt, borne):
    """Publiée x 100 000 ; certaines stations la publient déjà en degrés ; 0 = inconnue."""
    if not txt:
        return None
    x = float(txt)
    if x == 0:
        return None
    if abs(x) > borne:
        x /= 100000
    return round(x, 5) if abs(x) <= borne else None


def parse_heure(txt):
    h, m = txt.strip().replace(":", ".").split(".")[:2]
    return "23:59:59" if int(h) >= 24 else f"{int(h):02d}:{int(m):02d}"


def ouvrir_xml(chemin):
    if chemin.lower().endswith(".zip"):
        z = zipfile.ZipFile(chemin)
        return z.open(next(n for n in z.namelist() if n.lower().endswith(".xml")))
    return open(chemin, "rb")


def charger_xml(cur, chemin):
    col = Collecte(cur, "MINEFI_XML_ANNUEL", chemin)
    cur.execute("SELECT libelle, id_service FROM service")
    services = dict(cur.fetchall())
    cur.execute("SELECT libelle, id_carburant FROM carburant")
    carbus = dict(cur.fetchall())
    st, pro, ouv, pla, fer, prix, rup = [], [], [], [], [], [], []

    def vider():
        execute_values(cur, """INSERT INTO station VALUES %s ON CONFLICT (id_station) DO UPDATE SET
            adresse = EXCLUDED.adresse, code_postal = EXCLUDED.code_postal, ville_declaree = EXCLUDED.ville_declaree,
            latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, automate_24_24 = EXCLUDED.automate_24_24,
            code_implantation = EXCLUDED.code_implantation""", list({s[0]: s for s in st}.values()))
        if pro:
            execute_values(cur, "INSERT INTO proposer VALUES %s ON CONFLICT DO NOTHING", pro)
        if ouv:
            execute_values(cur, "INSERT INTO ouvrir VALUES %s ON CONFLICT (id_station, id_jour) DO UPDATE SET est_ferme = EXCLUDED.est_ferme",
                           list({o[:2]: o for o in ouv}.values()))
        if pla:
            execute_values(cur, "INSERT INTO plage_horaire VALUES %s ON CONFLICT DO NOTHING", pla)
        if fer:
            execute_values(cur, """INSERT INTO fermeture VALUES %s ON CONFLICT (id_station, date_debut) DO UPDATE SET
                date_fin = EXCLUDED.date_fin, type_fermeture = EXCLUDED.type_fermeture""", list({f[:2]: f for f in fer}.values()))
        if prix:
            res = execute_values(cur, """INSERT INTO releve_prix (id_station, id_carburant, date_maj, prix, id_collecte)
                VALUES %s ON CONFLICT DO NOTHING RETURNING id_station, id_carburant, date_maj""", prix, page_size=BATCH, fetch=True)
            col.inseres += len(res)
            if len(res) < len(prix):
                # Clé déjà présente. Si elle vient d'une collecte précédente : rechargement normal, ignoré.
                # Si elle vient de cette collecte : doublon dans la source -> rejet tracé.
                ok, manquants = set(res), []
                for p in prix:              # une clé insérée ne « couvre » qu'une seule ligne
                    if p[:3] in ok:
                        ok.discard(p[:3])
                    else:
                        manquants.append(p)
                res2 = execute_values(cur, """SELECT r.id_station, r.id_carburant, r.date_maj, r.prix
                    FROM releve_prix r JOIN (VALUES %s) AS k(s, c, d) ON r.id_station = k.s AND r.id_carburant = k.c
                    AND r.date_maj = k.d WHERE r.id_collecte = """ + str(col.id),
                    [p[:3] for p in manquants], fetch=True, page_size=BATCH)
                existants = {x[:3]: x[3] for x in res2}
                for p in manquants:
                    if p[:3] in existants:
                        col.rejeter("releve_prix", "doublon de clé (station, carburant, date_maj) dans la source",
                                    {"id_station": p[0], "id_carburant": p[1], "date_maj": p[2], "prix": p[3],
                                     "prix_deja_charge": existants[p[:3]]})
        if rup:
            execute_values(cur, """INSERT INTO rupture VALUES %s ON CONFLICT (id_station, id_carburant, date_debut) DO UPDATE SET
                date_fin = GREATEST(rupture.date_fin, EXCLUDED.date_fin), type_rupture = EXCLUDED.type_rupture""",
                           list({r[:3]: r for r in rup}.values()))
        for lst in (st, pro, ouv, pla, fer, prix, rup):
            lst.clear()

    try:
        for _, pdv in etree.iterparse(ouvrir_xml(chemin), tag="pdv", recover=True):
            sid = int(pdv.get("id"))
            h = pdv.find("horaires")
            pop = pdv.get("pop")
            st.append((sid, (pdv.findtext("adresse") or "").strip() or None, (pdv.get("cp") or "").strip().zfill(5),
                       (pdv.findtext("ville") or "").strip() or None,
                       parse_coord(pdv.get("latitude"), 90), parse_coord(pdv.get("longitude"), 180),
                       h is not None and h.get("automate-24-24") == "1", pop if pop in ("R", "A") else "N"))
            for s in pdv.iterfind("services/service"):
                lib = (s.text or "").strip()
                if lib:
                    if lib not in services:
                        cur.execute("INSERT INTO service (libelle) VALUES (%s) RETURNING id_service", (lib,))
                        services[lib] = cur.fetchone()[0]
                    pro.append((sid, services[lib]))
            if h is not None:
                for j in h.iterfind("jour"):
                    num, ferme = int(j.get("id")), j.get("ferme") == "1"
                    ouv.append((sid, num, ferme))
                    if not ferme:
                        for p in j.iterfind("horaire"):
                            if p.get("ouverture") and p.get("fermeture"):
                                pla.append((sid, num, parse_heure(p.get("ouverture")), parse_heure(p.get("fermeture"))))
            for f in pdv.iterfind("fermeture"):
                d = parse_date(f.get("debut"))
                if d and f.get("type") in ("T", "D"):
                    fer.append((sid, d, parse_date(f.get("fin")), f.get("type"), col.id))
            for p in pdv.iterfind("prix"):
                if not p.attrib:            # balise <prix/> vide : la station n'affiche aucun prix
                    continue
                d = parse_date(p.get("maj"))
                if DATE_MAX and d and d >= DATE_MAX:
                    continue
                col.recus += 1
                if not (d and p.get("valeur")):
                    col.rejeter("releve_prix", "date ou valeur manquante ou invalide", dict(p.attrib, id_station=sid))
                    continue
                x = float(p.get("valeur"))
                prix.append((sid, int(p.get("id")), d, x / 1000 if x > 100 else x, col.id))
            for r in pdv.iterfind("rupture"):
                if not r.attrib:            # balise <rupture/> vide : aucune rupture
                    continue
                deb = parse_date(r.get("debut"))
                cid = int(r.get("id")) if r.get("id") else carbus.get(r.get("nom"))
                if DATE_MAX and deb and deb >= DATE_MAX:
                    continue
                if not (deb and cid):
                    col.rejeter("rupture", "date de début invalide ou carburant inconnu", dict(r.attrib, id_station=sid))
                    continue
                fin = parse_date(r.get("fin"))
                t = r.get("type") or ""
                rup.append((sid, cid, deb, fin if fin is None or fin >= deb else None,
                            "definitive" if t.startswith("d") else "temporaire" if t.startswith("t") else "inconnu", col.id))
            pdv.clear()
            if len(prix) >= BATCH or len(st) >= 1000:
                vider()
        vider()
        rej = col.fermer()
        print(f"Prix : {col.recus} reçus, {col.inseres} insérés, {rej} rejets (voir rejet_chargement)")
    except Exception as e:
        cur.connection.rollback()
        cur.execute("SET search_path TO datacarbu")
        c2 = Collecte(cur, "MINEFI_XML_ANNUEL", chemin)
        c2.fermer(message=str(e)[:1000], statut="echec")
        cur.connection.commit()
        raise


# ------------------------------------------------------------------ 5. STATION -> COMMUNE
def departement_depuis_cp(cp):
    if cp.startswith("97"):
        return cp[:3]
    if cp.startswith("20"):
        return "2A" if int(cp) < 20200 else "2B"
    return cp[:2]


def rattacher_stations(cur):
    """Ordre : (code postal, nom) dans la base La Poste ; code postal à commune unique ;
    nom de commune INSEE dans le département. Les ARM sont ramenés à leur commune (COM)."""
    cur.execute("""SELECT d.code_postal, COALESCE(c.code_insee_parent, c.code_insee), c.libelle, d.libelle_acheminement, d.ligne_5
                   FROM desserte_postale d JOIN commune c USING (code_insee)""")
    par_cp_nom, par_cp = {}, {}
    for cp, code, lib, ach, l5 in cur.fetchall():
        par_cp.setdefault(cp, set()).add(code)
        for nom in (lib, ach, l5):
            if nom:
                par_cp_nom.setdefault((cp, norm(nom)), code)
    cur.execute("SELECT code_insee, libelle, code_departement FROM commune WHERE type_commune = 'COM'")
    par_nom = {}
    for code, lib, dep in cur.fetchall():
        par_nom.setdefault((dep, norm(lib)), code)
    cur.execute("SELECT id_station, code_postal, ville_declaree FROM station")
    maj, non_trouves, methodes = [], [], {"laposte": 0, "cp_unique": 0, "nom_insee": 0}
    for sid, cp, ville in cur.fetchall():
        v1 = norm(ville)
        v2 = norm(re.sub(r"\s+(\d+\s*(E|EME|ER)?|CEDEX.*)$", "", (ville or "").upper()))
        code = par_cp_nom.get((cp, v1)) or par_cp_nom.get((cp, v2))
        if code:
            methodes["laposte"] += 1
        elif len(par_cp.get(cp, ())) == 1:
            code = next(iter(par_cp[cp])); methodes["cp_unique"] += 1
        else:
            dep = departement_depuis_cp(cp)
            code = par_nom.get((dep, v1)) or par_nom.get((dep, v2))
            if code:
                methodes["nom_insee"] += 1
        (maj if code else non_trouves).append((code, sid) if code else (sid, cp, ville))
    execute_values(cur, "UPDATE station s SET code_insee = x.code FROM (VALUES %s) AS x(code, sid) WHERE s.id_station = x.sid",
                   maj, page_size=BATCH)
    print(f"Rattachement : {len(maj)} stations liées {methodes}, {len(non_trouves)} sans commune")
    if non_trouves:
        pd.DataFrame(non_trouves, columns=["id_station", "code_postal", "ville_declaree"]).to_csv(
            "stations_non_rattachees.csv", index=False, sep=";")
        print("  -> liste dans stations_non_rattachees.csv (géocodage inverse prévu à l'étape 2)")


# ------------------------------------------------------------------ MAIN
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dsn", default=os.environ.get("DATACARBU_DSN", "dbname=datacarbu"))
    ap.add_argument("--regions"); ap.add_argument("--departements"); ap.add_argument("--communes")
    ap.add_argument("--population"); ap.add_argument("--codes-postaux"); ap.add_argument("--xml")
    ap.add_argument("--date-max", help="exclut les prix et ruptures à partir de cette date (2026-07-01 = 1er semestre)")
    a = ap.parse_args()
    global DATE_MAX
    DATE_MAX = datetime.fromisoformat(a.date_max) if a.date_max else None
    with psycopg2.connect(a.dsn) as conn, conn.cursor() as cur:
        cur.execute("SET search_path TO datacarbu")
        if a.regions and a.departements and a.communes:
            charger_geo(cur, a.regions, a.departements, a.communes); conn.commit()
        if a.population:
            charger_population(cur, a.population); conn.commit()
        if a.codes_postaux:
            charger_codes_postaux(cur, a.codes_postaux); conn.commit()
        if a.xml:
            charger_xml(cur, a.xml); conn.commit()
        rattacher_stations(cur); conn.commit()


if __name__ == "__main__":
    main()
