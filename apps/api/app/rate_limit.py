"""Limite de débit en mémoire, par client, sur fenêtres glissantes.

Sert à plafonner les questions à l'agent IA : chacune coûte des appels au fournisseur d'IA.
Limite connue : le compteur vit dans le processus. Avec plusieurs processus ou conteneurs, chacun compte
à part (la limite réelle est multipliée par leur nombre) et un redémarrage remet les compteurs à zéro.
Il reste donc un garde-fou contre l'emballement, pas un quota de facturation.
"""
import time
from collections import deque
from threading import Lock
from typing import Callable


class SlidingWindowLimiter:
    def __init__(self, limits: list[tuple[int, int]], clock: Callable[[], float] = time.monotonic):
        """limits : liste de (durée de la fenêtre en secondes, nombre maximal de demandes)."""
        if not limits or any(w <= 0 or n <= 0 for w, n in limits):
            raise ValueError("chaque limite doit avoir une fenêtre et un maximum strictement positifs")
        self._limits = sorted(limits)
        self._longest = self._limits[-1][0]
        self._clock = clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = Lock()

    def hit(self, key: str) -> int | None:
        """Enregistre une demande. Renvoie None si elle passe, sinon le nombre de secondes à attendre.
        Une demande refusée n'est pas comptée : attendre le délai suffit pour repasser."""
        now = self._clock()
        with self._lock:
            hits = self._hits.setdefault(key, deque())
            while hits and now - hits[0] >= self._longest:
                hits.popleft()
            wait = 0.0
            for window, maximum in self._limits:
                recent = [t for t in hits if now - t < window]
                if len(recent) >= maximum:
                    wait = max(wait, window - (now - recent[len(recent) - maximum]))
            if wait > 0:
                return max(1, int(wait) + 1)
            hits.append(now)
            return None
