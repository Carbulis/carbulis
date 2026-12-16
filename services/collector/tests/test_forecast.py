"""Calcul de la prévision : tests sans base de données."""
from datetime import date, timedelta

from datacarbu_collector.forecast import MIN_N_PER_DAY, MIN_POINTS, SeriesPoint, forecast7

START = date(2026, 12, 1)


def serie(values, n=5000):
    return [SeriesPoint(START + timedelta(days=i), v, n) for i, v in enumerate(values)]


def test_pas_assez_de_jours_fiables_aucune_prevision():
    fc = forecast7(serie([1.70] * (MIN_POINTS - 1)))
    assert not fc.ok and fc.points == [] and "requis" in fc.reason


def test_jours_peu_fournis_sont_ignores():
    fc = forecast7(serie([1.70] * 14, n=MIN_N_PER_DAY - 1))
    assert not fc.ok and fc.used_points == 0


def test_serie_constante_donne_une_prevision_plate():
    fc = forecast7(serie([1.700] * 14))
    assert fc.ok and fc.trend == "flat" and len(fc.points) == 7
    assert all(abs(p.value - 1.70) < 1e-9 and abs(p.high - p.low) < 1e-9 for p in fc.points)


def test_hausse_reguliere_donne_tendance_haussiere():
    fc = forecast7(serie([1.60 + 0.004 * i for i in range(14)]))
    assert fc.ok and fc.trend == "up"
    assert fc.points[-1].value > fc.points[0].value > 1.60 + 0.004 * 13 - 0.01


def test_baisse_reguliere_donne_tendance_baissiere():
    assert forecast7(serie([1.80 - 0.005 * i for i in range(14)])).trend == "down"


def test_dates_et_intervalle_croissant():
    values = [1.70 + (0.01 if i % 2 else -0.01) for i in range(14)]
    fc = forecast7(serie(values))
    assert fc.points[0].day == START + timedelta(days=14)
    assert fc.points[-1].day == START + timedelta(days=20)
    widths = [p.high - p.low for p in fc.points]
    assert widths == sorted(widths) and widths[0] > 0
    assert all(p.low <= p.value <= p.high for p in fc.points)


def test_seuls_les_14_derniers_jours_comptent():
    fc = forecast7(serie([9.0] * 10 + [1.70] * 14))
    assert fc.used_points == 14 and abs(fc.points[0].value - 1.70) < 1e-6


def test_confiance_elevee_reservee_aux_series_completes_et_stables():
    assert forecast7(serie([1.700 + 0.0005 * (i % 2) for i in range(14)])).confidence == "high"
    assert forecast7(serie([1.70] * 8)).confidence == "low"          # 8 jours : trop court
    bruit = forecast7(serie([1.70 + (0.15 if i % 2 else -0.15) for i in range(14)]))
    assert bruit.confidence == "low"
