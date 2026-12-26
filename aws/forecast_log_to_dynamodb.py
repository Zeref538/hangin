"""Copy data/forecast_log.csv into the hangin-forecast-log DynamoDB table.

Re-runnable: an item's key is city + made_for + horizon, so a second run
overwrites instead of duplicating.

    py -3 aws/forecast_log_to_dynamodb.py data/forecast_log.csv

Needs the AWS CLI signed in (aws login). No Python packages beyond the
standard library: the CLI does the uploading.
"""
import csv
import json
import os
import subprocess
import sys
import tempfile

TABLE = "hangin-forecast-log"
REGION = "ap-northeast-1"
BATCH = 25  # the BatchWriteItem limit
NUMS = ("low", "high", "naive", "openmeteo", "actual")


def to_item(row):
    item = {
        "city": {"S": row["city"]},
        "made_for_horizon": {"S": f'{row["made_for"]}#{int(row["horizon_h"]):02d}'},
        "target_time": {"S": row["target_time"]},
        "model": {"S": row["model"]},
    }
    for key in NUMS:
        value = (row.get(key) or "").strip()
        if value:
            item[key] = {"N": value}
    return {"PutRequest": {"Item": item}}


def write_batch(items):
    """Send one batch, retrying whatever DynamoDB throttled."""
    handle, path = tempfile.mkstemp(suffix=".json")
    try:
        with os.fdopen(handle, "w") as out:
            json.dump({TABLE: items}, out)
        for attempt in range(5):
            result = subprocess.run(
                ["aws", "dynamodb", "batch-write-item",
                 # Forward slashes only: the CLI reads this as a URL, and a
                 # Windows backslash in it is an escape, not a folder break.
                 "--request-items", "file://" + path.replace(os.sep, "/"),
                 "--region", REGION,
                 "--query", "length(UnprocessedItems)", "--output", "text"],
                capture_output=True, text=True,
            )
            if result.returncode == 0 and result.stdout.strip() == "0":
                return
            if attempt == 4:
                raise SystemExit(
                    f"batch failed after 5 tries: {result.stdout}{result.stderr}")
    finally:
        os.unlink(path)


def main(csv_path):
    with open(csv_path, newline="") as handle:
        rows = [to_item(row) for row in csv.DictReader(handle)]
    for start in range(0, len(rows), BATCH):
        write_batch(rows[start:start + BATCH])
    print(f"wrote {len(rows)} rows to {TABLE}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "data/forecast_log.csv")
