"""Accès réservé aux clients pilotes : une clé par client, jamais stockée en clair.

L'environnement contient seulement l'empreinte SHA-256 de chaque clé. Pour créer une clé :
    python -m app.auth NOM_DU_CLIENT      (affiche la clé UNE fois, et la ligne à mettre dans API_KEYS)
"""
import hashlib
import hmac
import secrets
import sys


def digest(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def client_for(key: str | None, api_keys: dict[str, str]) -> str | None:
    """Nom du client si la clé est connue, sinon None. Comparaison à temps constant."""
    if not key:
        return None
    candidate = digest(key)
    found = None
    for known, name in api_keys.items():
        if hmac.compare_digest(candidate, known):
            found = name
    return found


if __name__ == "__main__":
    if len(sys.argv) != 2 or not sys.argv[1].replace("-", "").replace("_", "").isalnum():
        sys.exit("Usage : python -m app.auth NOM_DU_CLIENT (lettres, chiffres, - et _)")
    key = secrets.token_urlsafe(32)
    print(f"Clé à transmettre au client (non récupérable ensuite) : {key}")
    print(f"À ajouter dans API_KEYS (Coolify) : {sys.argv[1]}:{digest(key)}")
