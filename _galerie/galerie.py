#!/usr/bin/env python3
"""Builds the Starfall captures gallery: WebP thumbnails and full images, one section per PR, newest first.

Usage: galerie.py <captures checkout> <prs.json> <added.tsv> <dates.tsv> <out dir>
added.tsv: commit rank and path of each added file; dates.tsv: commit date and path.
"""
import json
import os
import re
import sys
from PIL import Image

src, prs_path, added_path, dates_path, out = sys.argv[1:6]
prs = json.load(open(prs_path))
by_branch = {}
for p in sorted(prs, key=lambda p: p["number"]):
    by_branch[p["headRefName"]] = p  # the last PR of a branch wins (#15 over #14 for exploration)

order = {}
dates = {}
for line in open(added_path):
    rank, path = line.rstrip("\n").split("\t")
    order.setdefault(path, int(rank))
for line in open(dates_path):
    d, path = line.rstrip("\n").split("\t")
    dates.setdefault(path, d)


def shot_key(branch: str, f: str):
    """Commit order, then "avant" before "après" within a commit, then name."""
    name = f[:-4]
    step = 0 if "avant" in name else 2 if "apres" in name else 1
    return (order.get(f"{branch}/{f}", 10**9), step, name)

WORDS = {
    "bureau": "ordinateur", "mobile": "téléphone", "large": "1920 × 1080", "paysage": "paysage",
    "apres": "après", "equipementier": "équipementier", "epave": "épave", "epaves": "épaves",
    "debris": "débris", "cite": "cité", "nebuleuse": "Nébuleuse", "ecran": "écran", "ecrans": "écrans",
    "presentation": "présentation", "activites": "activités", "journalieres": "journalières",
    "evenements": "événements", "iem": "IEM", "hud": "HUD", "fini": "fini", "vol": "en vol",
    "elite": "élite", "elites": "élites", "nomme": "nommé", "nommes": "nommés", "systeme": "système",
    "revue": "revue :", "faq": "FAQ", "decodee": "décodée", "deux": "deux", "frontiere": "Frontière", "abysse": "Abysse", "lumen": "Lumen",
    "citadelle": "Citadelle", "phare": "Phare", "varek": "Varek", "reine": "Reine", "hurlant": "Hurlant",
    "veilleur": "Veilleur", "leviathan": "Léviathan", "heron": "Héron", "faucon": "Faucon",
    "bastion": "Bastion", "moucheron": "Moucheron", "amiral": "Amiral", "detresse": "détresse",
    "recolte": "récolte", "chantier": "chantier", "naval": "naval", "quete": "quête", "tete": "tête",
    "decodage": "décodage", "sonde": "sonde", "sondes": "sondes", "releve": "relevé", "rouille": "Rouille",
    "escadre": "Escadre", "noire": "noire", "kappa": "Kappa", "origine": "Origine", "carte": "carte",
}


def caption(name: str) -> str:
    words = [WORDS.get(w, w) for w in name.split("-")]
    text = " ".join(words).replace(" :", " :")
    return text[0].upper() + text[1:]


os.makedirs(out, exist_ok=True)
sections = []
for branch in sorted(os.listdir(src)):
    folder = os.path.join(src, branch)
    if not os.path.isdir(folder) or branch.startswith("."):
        continue
    files = sorted((f for f in os.listdir(folder) if f.endswith(".png")), key=lambda f: shot_key(branch, f))
    if not files:
        continue
    pr = by_branch.get(branch, {})
    shots = []
    for f in files:
        name = f[:-4]
        im = Image.open(os.path.join(folder, f)).convert("RGB")
        os.makedirs(os.path.join(out, "img", branch), exist_ok=True)
        full = f"img/{branch}/{name}.webp"
        thumb = f"img/{branch}/{name}.min.webp"
        im.save(os.path.join(out, full), "WEBP", quality=84, method=6)
        t = im.copy()
        t.thumbnail((560, 560))
        t.save(os.path.join(out, thumb), "WEBP", quality=78, method=6)
        shots.append({
            "full": full, "thumb": thumb, "w": im.width, "h": im.height, "caption": caption(name),
            "rank": order.get(f"{branch}/{f}", 0),
        })
    sections.append({
        "id": branch,
        "pr": pr.get("number"),
        "title": pr.get("title", branch),
        "state": pr.get("state", ""),
        "date": dates.get(f"{branch}/{files[0]}", pr.get("createdAt", "")[:10]),
        "shots": shots,
    })

sections.sort(key=lambda s: (s["pr"] or 0), reverse=True)
# Featured: the newest full-screen capture in flight (16:9 or so, at least 1 000 px wide, not a menu screen).
SCREENS = re.compile(r"atelier|quai|contrat|equipementier|carte|titre|version|presentation|contenu|faq|hangar|chantier")
wide = [(p["rank"], si, pi) for si, s in enumerate(sections) for pi, p in enumerate(s["shots"])
        if p["w"] >= 1000 and 1.5 <= p["w"] / p["h"] <= 1.9 and not SCREENS.search(p["full"])]
if wide:
    _, si, pi = max(wide)
    sections[si]["shots"][pi]["feat"] = True
data = json.dumps(sections, ensure_ascii=False)
total = sum(len(s["shots"]) for s in sections)
template = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "index.template.html")).read()
html = template.replace("/*DATA*/[]", data).replace("{{TOTAL}}", str(total)).replace("{{PRS}}", str(len(sections)))
open(os.path.join(out, "index.html"), "w").write(html)
print(total, "captures,", len(sections), "sections")
