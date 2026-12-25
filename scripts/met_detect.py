"""CPU-only Met pilot. Save per-view, per-person evidence for offline curation."""

import hashlib
import json
import time
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from zipfile import ZipFile

import cv2
import numpy as np
import onnxruntime as ort
import requests
from met_images import CACHE, WORK, cohort
from rtmlib import YOLOX, RTMPose

BASE = "https://download.openmmlab.com/mmpose/v1/projects/rtmposev1/onnx_sdk/"
MODELS = {
    "yolox": (
        "yolox_m_8xb8-300e_humanart-c2c7a14a",
        "3dea6513388889f0fff4b77bf7a26013600321b9eb9ceb0e9a400a82572f5f23",
    ),
    "rtmpose": (
        "rtmpose-m_simcc-body7_pt-body7_420e-256x192-e48f03d0_20230504",
        "5c0a4bf67953e6d2ac43ce15e77dc9d5d354ae18430a47d2c5963a7bc5683e3c",
    ),
}
FLIP = [0, 2, 1, 4, 3, 6, 5, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15]
RUN = WORK / "met-rtm-v2"


def model(name):
    archive, checksum = MODELS[name]
    path = WORK / (name + ".onnx")
    if not path.exists():
        response = requests.get(BASE + archive + ".zip", timeout=120)
        response.raise_for_status()
        with ZipFile(BytesIO(response.content)) as bundle:
            data = bundle.read(
                next(p for p in bundle.namelist() if p.endswith(".onnx"))
            )
        if hashlib.sha256(data).hexdigest() != checksum:
            raise ValueError("Unexpected model download")
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest() != checksum:
        raise ValueError("Unexpected model file")
    return str(path)


def restore(points, turn, width, height):
    x, y = points.T
    if turn == 1:
        return np.column_stack((width - 1 - y, x))
    if turn == -1:
        return np.column_stack((y, height - 1 - x))
    return points


def candidates(image, detector, pose, group):
    height, width = image.shape[:2]
    boxes = detector(image)
    boxes = sorted(boxes, key=lambda b: -(b[2] - b[0]) * (b[3] - b[1]))[:3]
    for box in boxes or [[0, 0, width, height]]:
        x1, y1, x2, y2 = np.clip(box, 0, [width, height, width, height])
        if (
            min(x2 - x1, y2 - y1) < 24
            or max(x2 - x1, y2 - y1) < min(width, height) * 0.23
        ):
            continue
        turns = [0]
        if group == "reclining" or (x2 - x1) > (y2 - y1) * 1.1:
            turns += [1, -1]
        for turn in turns:
            frame = np.ascontiguousarray(np.rot90(image, turn))
            w = frame.shape[1]
            region = {
                0: [x1, y1, x2, y2],
                1: [y1, width - x2, y2, width - x1],
                -1: [height - y2, x1, height - y1, x2],
            }[turn]
            a, b, c, d = region
            points, conf = pose(frame, [region])
            reflected, conf2 = pose(cv2.flip(frame, 1), [[w - c, b, w - a, d]])
            back = reflected[0, FLIP].copy()
            back[:, 0] = w - 1 - back[:, 0]
            score = (conf[0] + conf2[0, FLIP]) / 2
            delta = np.linalg.norm(points[0] - back, axis=1) / max(c - a, d - b)
            merged = (points[0] + back) / 2
            # Do not average two limbs across a left/right disagreement.
            merged[delta > 0.08] = points[0][delta > 0.08]
            raw = restore(merged, turn, width, height) / [width, height]
            yield dict(
                box=bool(boxes),
                turn=turn,
                points=np.round(raw, 5).tolist(),
                score=score.astype(float).round(4).tolist(),
                error=delta.astype(float).round(4).tolist(),
            )


def bounded(tool, name, **kwargs):
    path = model(name)
    runner = tool(path, **kwargs)
    # Avoid two competing pools of busy-waiting threads on a shared desktop.
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    runner.session = ort.InferenceSession(
        path, options, providers=["CPUExecutionProvider"]
    )
    return runner


def main():
    cv2.setNumThreads(1)
    RUN.mkdir(exist_ok=True)
    detector = bounded(YOLOX, "yolox", score_thr=0.42)
    pose = bounded(RTMPose, "rtmpose")
    rows = sorted(
        cohort(), key=lambda r: r["samplingGroup"] not in ("kneeling", "reclining")
    )
    start = time.monotonic()

    def process(row):
        oid = row["objectID"]
        target = RUN / (oid + ".json")
        if target.exists():
            return
        path = CACHE / (oid + ".jpg")
        if not path.exists():
            raise FileNotFoundError(path)
        img = cv2.imread(str(path))
        height, width = img.shape[:2]
        results = list(candidates(img, detector, pose, row["samplingGroup"]))
        temp = target.with_suffix(".tmp")
        temp.write_text(
            json.dumps(dict(aspect=width / height, candidates=results)),
            encoding="utf-8",
        )
        temp.replace(target)

    with ThreadPoolExecutor(max_workers=4) as pool:
        for n, _ in enumerate(pool.map(process, rows), 1):
            if n % 50 == 0:
                print(n, round(time.monotonic() - start, 2), flush=True)


if __name__ == "__main__":
    main()
