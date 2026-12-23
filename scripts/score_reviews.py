"""Score manually classified review findings against the three known issues."""

import argparse
import re


KNOWN = {"A", "B", "C"}


def parse_run(value):
    if value == "-":
        return set()
    reports = set()
    for item in value.split(","):
        if item not in KNOWN and not re.fullmatch(r"X[1-9][0-9]*", item):
            raise argparse.ArgumentTypeError(f"invalid finding {item!r}")
        if item in reports:
            raise argparse.ArgumentTypeError(f"duplicate finding {item!r}")
        reports.add(item)
    return reports


def ids(items):
    return ",".join(sorted(items)) or "-"


def recall(count):
    return f"{count}/{len(KNOWN)}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "runs", metavar="RUN", nargs="+", type=parse_run,
        help="comma-separated known issues (A,B,C) and false alarms (X1,X2,...), or - for no reports",
    )
    runs = parser.parse_args().runs
    detections = [reports & KNOWN for reports in runs]
    for number, (reports, found) in enumerate(zip(runs, detections), 1):
        fdp = f"{len(reports - KNOWN)}/{len(reports)}" if reports else "N/A"
        print(f"run {number} recall={recall(len(found))} fdp={fdp} missed={ids(KNOWN - found)}")

    if len(runs) == 1:
        print("variability=N/A")
        return
    counts = [len(found) for found in detections]
    inconsistent = set.union(*detections) - set.intersection(*detections)
    print(f"recall_range={recall(min(counts))}..{recall(max(counts))} inconsistent={ids(inconsistent)}")


if __name__ == "__main__":
    main()
