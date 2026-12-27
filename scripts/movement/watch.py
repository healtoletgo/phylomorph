# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["mediapipe==1.5.0", "opencv-python-headless", "numpy"]
# ///
"""One person in a video, as places of 33 landmarks, for read.ts.

    watch.py model.task video

One line of JSON (wide, high, frames), then for each frame kept 33 x 9 little-endian float32 on standard output: the
place about the hips in metres (x, y, z), the place in the picture (x and y as shares of it, z), how visible, how present,
and the time in seconds. A frame with nobody in it is NaN but for its time.
"""

import json
import sys

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions, vision

KEEPS = 30


def main():
    if len(sys.argv) != 3:
        raise SystemExit("Supply the pose model and one video.")
    model, name = sys.argv[1:]
    video = cv2.VideoCapture(name)
    if not video.isOpened():
        raise SystemExit(f"{name}: cannot be opened as a video")
    options = vision.PoseLandmarkerOptions(
        # (the graphics chip is eight times as fast as the processor here)
        base_options=BaseOptions(model_asset_path=model, delegate=BaseOptions.Delegate.GPU),
        running_mode=vision.RunningMode.VIDEO,
        num_poses=1,
    )
    rows = []
    wide = high = 0
    with vision.PoseLandmarker.create_from_options(options) as finder:
        # (each frame says its own time: some files are wrong about how many they have a second)
        i, last, due = -1, -1.0, 0.0
        while video.grab():
            i += 1
            t = video.get(cv2.CAP_PROP_POS_MSEC) / 1000
            if t < due - 0.004:
                continue
            if t <= last:
                raise SystemExit(f"{name}: frame {i} is at {t} s, after one at {last} s")
            ok, picture = video.retrieve()
            if not ok:
                raise SystemExit(f"{name}: frame {i} cannot be decoded")
            last, due = t, max(due + 1 / KEEPS, t)
            high, wide = picture.shape[:2]
            image = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(picture, cv2.COLOR_BGR2RGB))
            found = finder.detect_for_video(image, round(1000 * t))
            row = np.full((33, 9), np.nan, "<f4")
            row[:, 8] = t
            if found.pose_world_landmarks:
                for k, (a, b) in enumerate(zip(found.pose_world_landmarks[0], found.pose_landmarks[0], strict=True)):
                    row[k, :8] = (a.x, a.y, a.z, b.x, b.y, b.z, a.visibility, a.presence)
            rows.append(row)
    if not rows:
        raise SystemExit(f"{name}: has no frames")
    head = {"wide": wide, "high": high, "frames": len(rows)}
    sys.stdout.buffer.write(json.dumps(head).encode() + b"\n" + np.stack(rows).tobytes())


main()
