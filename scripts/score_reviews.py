"""Score manually classified review findings across independent runs."""

import argparse
import re


def parse_ids(value):
    items = value.split(",")
    if len(items) != len(set(items)):
        raise argparse.ArgumentTypeError(f"duplicate ID in {value!r}")
    for item in items:
        if not re.fullmatch(r"[A-Z]+|[TX][1-9][0-9]*", item):
            raise argparse.ArgumentTypeError(f"invalid finding {item!r}")
    return set(items)


def parse_run(value):
    return set() if value == "-" else parse_ids(value)


def ids(items):
    return ",".join(sorted(items)) or "-"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--known", type=parse_ids, default="A,B,C",
                        help="comma-separated reference IDs (uppercase letters only)")
    parser.add_argument(
        "runs", metavar="RUN", nargs="+", type=parse_run,
        help="reference IDs, additional true findings (T1,...) and false alarms (X1,...) separated by commas, or - for no reports",
    )
    args = parser.parse_args()
    known, runs = args.known, args.runs
    if any(not item.isalpha() for item in known):
        parser.error("reference IDs must contain letters only")
    unknown = {item for run in runs for item in run if item.isalpha()} - known
    if unknown:
        parser.error(f"unknown IDs: {ids(unknown)}")

    detections = [reports & known for reports in runs]
    total = len(known)
    for number, (reports, found) in enumerate(zip(runs, detections), 1):
        false_alarms = sum(item.startswith("X") for item in reports - known)
        fdp = f"{false_alarms}/{len(reports)}" if reports else "N/A"
        print(f"run {number} recall={len(found)}/{total} fdp={fdp} missed={ids(known - found)}")

    if len(runs) == 1:
        print("variability=N/A")
        return
    counts = [len(found) for found in detections]
    any_run = set.union(*detections)
    every_run = set.intersection(*detections)
    print(f"recall_range={min(counts)}/{total}..{max(counts)}/{total} inconsistent={ids(any_run - every_run)}")
    print(f"overall={sum(counts)}/{total * len(runs)} always={ids(every_run)} never={ids(known - any_run)}")


if __name__ == "__main__":
    main()
