"""Bound the lab's text logs and shared activity journal on Linux."""
import fcntl
import os
import sys
from pathlib import Path

MIB = 1024 * 1024
BACKUPS = 2


def trim_existing(path, limit):
    if not path.exists() or path.stat().st_size <= limit:
        return
    temporary = path.with_name(path.name + ".trim")
    with path.open("rb") as source, temporary.open("wb") as target:
        source.seek(-limit - 1, os.SEEK_END)
        source.readline(limit + 1)  # discard the leading partial record
        target.write(source.read(limit))
    os.replace(temporary, path)


def rotate(path):
    for index in range(BACKUPS, 0, -1):
        source = Path(f"{path}.{index - 1}") if index > 1 else path
        if source.exists():
            os.replace(source, f"{path}.{index}")


def stream(path, limit):
    trim_existing(path, limit)
    output = path.open("ab", buffering=0)
    try:
        size = output.tell()
        while line := sys.stdin.buffer.readline(64 * 1024):
            if size + len(line) > limit:
                output.close()
                rotate(path)
                output = path.open("ab", buffering=0)
                size = 0
            output.write(line)
            size += len(line)
            sys.stdout.buffer.write(line)
            sys.stdout.buffer.flush()
    finally:
        output.close()


def append(path, limit, record):
    if len(record) > limit:
        raise ValueError("activity record exceeds file size limit")
    with path.with_suffix(".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        trim_existing(path, limit)
        if path.exists() and path.stat().st_size + len(record) > limit:
            rotate(path)
        with path.open("ab") as output:
            output.write(record)


if __name__ == "__main__":
    mode, filename = sys.argv[1:3]
    path = Path(filename)
    path.parent.mkdir(parents=True, exist_ok=True)
    if mode == "stream":
        stream(path, 8 * MIB)
    elif mode == "activity":
        append(path, MIB, (sys.argv[3] + "\n").encode())
    else:
        raise SystemExit("expected stream or activity")
