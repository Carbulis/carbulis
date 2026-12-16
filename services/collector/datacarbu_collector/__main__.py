"""Command line: python -m datacarbu_collector collect | forecast | closures

Exit code: 0 = success or partial, 1 = the run failed (journal row says why), 2 = configuration
or database unreachable (nothing could be written to the journal).
"""
import argparse
import json
import logging
import sys

from .closures import run_closures
from .config import ConfigError, Settings
from .forecast import run_forecast
from .run import run_collection


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="datacarbu_collector", description=__doc__.splitlines()[0])
    parser.add_argument("command", choices=["collect", "forecast", "closures"],
                        help="collect: one run, every 30 minutes; forecast: daily 7-day forecast; "
                             "closures: daily closures of stations")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s", stream=sys.stdout)
    if args.command == "forecast":
        return _forecast()
    if args.command == "closures":
        return _closures()
    try:
        result = run_collection(Settings.from_env())
    except ConfigError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        return 2
    except Exception as exc:      # database unreachable: print the class only, never a connection string
        print(f"Database unreachable: {type(exc).__name__}", file=sys.stderr)
        return 2
    print(json.dumps({"statut": result.status, "recus": result.received, "inseres": result.inserted,
                      "ignores": result.ignored, "message": result.message}, ensure_ascii=False))
    return 1 if result.status == "echec" else 0


def _forecast() -> int:
    try:
        result = run_forecast(Settings.from_env())
    except ConfigError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        return 2
    except Exception as exc:      # base injoignable : la classe seulement, jamais de chaîne de connexion
        print(f"Database unreachable: {type(exc).__name__}", file=sys.stderr)
        return 2
    print(json.dumps(result, ensure_ascii=False, default=str))
    return 1 if result["statut"] == "echec" else 0


def _closures() -> int:
    try:
        result = run_closures(Settings.from_env())
    except ConfigError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        return 2
    except Exception as exc:      # database unreachable: the class only, never a connection string
        print(f"Database unreachable: {type(exc).__name__}", file=sys.stderr)
        return 2
    print(json.dumps(result, ensure_ascii=False, default=str))
    return 1 if result["statut"] == "echec" else 0


if __name__ == "__main__":
    sys.exit(main())
