"""Camera se chehre ka expression pehchanna (OpenCV).

Har reading stdout par ek JSON line hai.
stdin par "mirror on" likho to haath aur chehre ki jagah bhi bhejta hai. Koi frame na disk par jaata hai na internet par.
Parent app stdin band kare to camera chhod kar band ho jaata hai.

    python emotion.py                  # camera
    python emotion.py --image a.jpg    # ek photo par test
"""
import argparse
import json
import math
import sys
import threading
import time
from pathlib import Path

LABELS = ["angry", "disgust", "fearful", "happy", "neutral", "sad", "surprised"]
MODELS = Path(__file__).resolve().parent / "models"


def emit(**data):
    print(json.dumps(data), flush=True)


try:
    import cv2
    import numpy as np
except ImportError:
    emit(type="error", message="OpenCV install nahi hai: pip install -r emotion/requirements.txt")
    sys.exit(1)

# MobileFaceNet ke 112x112 input mein aankh, naak aur honth ki jagah
TEMPLATE = np.array(
    [[38.29, 51.70], [73.53, 51.50], [56.03, 71.74], [41.55, 92.37], [70.73, 92.20]],
    dtype=np.float32,
)


class Recognizer:
    def __init__(self):
        # bytes se padhte hain: Windows par Hindi/special path mein bhi chalega
        yunet = np.fromfile(MODELS / "face_detection_yunet_2023mar.onnx", dtype=np.uint8)
        fer = np.fromfile(MODELS / "facial_expression_recognition_mobilefacenet_2022july.onnx", dtype=np.uint8)
        self.detector = cv2.FaceDetectorYN.create("onnx", yunet, np.empty(0, np.uint8), (320, 320), 0.8)
        self.model = cv2.dnn.readNetFromONNX(fer)

    def read(self, frame):
        """Sabse bade chehre ka (label, score), ya None."""
        face = self.find(frame)
        return None if face is None else self.classify(frame, face)

    def find(self, frame):
        height, width = frame.shape[:2]
        self.detector.setInputSize((width, height))
        _, faces = self.detector.detect(frame)
        return None if faces is None else max(faces, key=lambda f: f[2] * f[3])

    def classify(self, frame, face):
        points = face[4:14].reshape(5, 2).astype(np.float32)
        matrix, _ = cv2.estimateAffinePartial2D(points, TEMPLATE, method=cv2.LMEDS)
        if matrix is None:
            return None
        aligned = cv2.warpAffine(frame, matrix, (112, 112))
        blob = cv2.dnn.blobFromImage(aligned, 1 / 127.5, (112, 112), (127.5, 127.5, 127.5), swapRB=True)
        self.model.setInput(blob)
        logits = self.model.forward().ravel()
        odds = np.exp(logits - logits.max())
        odds /= odds.sum()
        best = int(odds.argmax())
        return LABELS[best], round(float(odds[best]), 3)


class Hands:
    """Do haathon tak ke 21 points (OpenCV Zoo ke MediaPipe models)."""

    def __init__(self):
        sys.path.insert(0, str(Path(__file__).resolve().parent / "zoo"))
        from mp_handpose import MPHandPose
        from mp_palmdet import MPPalmDet
        self.palms = MPPalmDet(str(MODELS / "palm_detection_mediapipe_2023feb.onnx"), scoreThreshold=0.35)
        self.pose = MPHandPose(str(MODELS / "handpose_estimation_mediapipe_2023feb.onnx"), confThreshold=0.7)

    def read(self, frame):
        """Har haath: 21 [x, y], dono frame ki chaudai se bhaag diye hue."""
        width = frame.shape[1]
        palms = self.palms.infer(frame)
        hands = []
        for palm in sorted(palms, key=lambda p: -p[-1])[:3]:
            if len(hands) == 2:
                break
            found = self.pose.infer(frame, palm)
            if found is not None:
                points = found[4:67].reshape(21, 3)[:, :2] / width
                hands.append([[round(float(x), 4), round(float(y), 4)] for x, y in points])
        return hands


def body(frame, face, hands):
    """Chehra kahan hai, kitna jhuka hai, aur haath."""
    width = frame.shape[1]
    data = {"hands": hands.read(frame), "face": None}
    if face is not None:
        x, y, w, h = (float(v) for v in face[:4])
        roll = math.atan2(float(face[7] - face[5]), float(face[6] - face[4]))
        data["face"] = {"x": round((x + w / 2) / width, 4), "y": round((y + h / 2) / width, 4),
                        "w": round(w / width, 4), "roll": round(roll, 3)}
    return data


def say(text):
    """Jaanch ki baatein stderr par (terminal mein dikhti hain)."""
    print(text, file=sys.stderr, flush=True)


def open_camera(first=0):
    """Har camera aur har tareeka try karo jab tak sach mein tasveer na aaye."""
    apis = [("DirectShow", cv2.CAP_DSHOW), ("Media Foundation", cv2.CAP_MSMF)] if sys.platform == "win32" \
        else [("default", cv2.CAP_ANY)]
    opened = False
    # kabhi kabhi 0 number par virtual ya band camera hota hai
    for index in [first] + [i for i in range(4) if i != first]:
        for name, api in apis:
            camera = cv2.VideoCapture(index, api)
            if not camera.isOpened():
                camera.release()
                say(f"Camera {index} ({name}): nahi khula")
                continue
            opened = True
            frames, brightest = 0, 0.0
            # kuch webcam shuru mein kai second kaale frame dete hain
            until = time.monotonic() + 5
            while time.monotonic() < until:
                ok, frame = camera.read()
                if ok:
                    frames += 1
                    brightest = max(brightest, float(frame.mean()))
                    if brightest > 8:
                        say(f"Camera {index} ({name}): chal gaya, {frame.shape[1]}x{frame.shape[0]}")
                        return camera, None
                time.sleep(0.05)
            camera.release()
            say(f"Camera {index} ({name}): {frames} frame, roshni {brightest:.1f}/255")
    if opened:
        return None, "Camera se sirf kaali tasveer mili. Windows Camera app aur baaki video apps band karke dobara try karo."
    return None, "Camera nahi khula. Windows Settings > Privacy > Camera mein desktop apps ko ijazat do, aur Zoom jaisi apps band karo."


def report(result):
    # terminal mein haath se chalaya ho to padhne layak likho
    if sys.stdout.isatty():
        print("Chehra nahi dikh raha" if result is None else f"Chehra dikha: {result[0]} ({result[1]:.0%})", flush=True)
        return
    if result is None:
        emit(type="noface")
    else:
        emit(type="face", emotion=result[0], score=result[1])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--image")
    parser.add_argument("--camera", type=int, default=0)
    parser.add_argument("--hands", action="store_true", help="--image ke saath haath bhi dikhao")
    args = parser.parse_args()
    cv2.setNumThreads(2)  # baaki cores app ke liye
    recognizer = Recognizer()

    if args.image:
        frame = cv2.imread(args.image)
        if frame is None:
            emit(type="error", message="Photo nahi khuli")
            return 1
        if args.hands:
            emit(type="body", **body(frame, recognizer.find(frame), Hands()))
        report(recognizer.read(frame))
        return 0

    stop = threading.Event()
    mirror = threading.Event()

    def listen():
        for line in sys.stdin:
            if line.strip() == "mirror on":
                mirror.set()
            elif line.strip() == "mirror off":
                mirror.clear()
        stop.set()

    threading.Thread(target=listen, daemon=True).start()
    camera, problem = open_camera(args.camera)
    if camera is None:
        emit(type="error", message=problem)
        return 1
    emit(type="ready")
    failures = 0
    last = 0.0
    last_body = 0.0
    hands = None
    try:
        while not stop.is_set():
            ok, frame = camera.read()  # lagataar padho, warna purane frame milte hain
            if not ok:
                failures += 1
                if failures > 50:
                    emit(type="error", message="Camera se frame nahi aa rahe")
                    return 1
                time.sleep(0.1)
                continue
            failures = 0
            now = time.monotonic()
            mood_due = now - last >= 0.35
            body_due = mirror.is_set() and now - last_body >= 0.09
            if mood_due or body_due:
                # badi tasveer ko yahin chhota karo; camera ki setting ko mat chhedo
                if frame.shape[1] > 640:
                    frame = cv2.resize(frame, None, fx=640 / frame.shape[1], fy=640 / frame.shape[1])
                face = recognizer.find(frame)
                if body_due:
                    last_body = now
                    try:
                        hands = hands or Hands()
                        emit(type="body", **body(frame, face, hands))
                    except Exception as error:  # mirror fail ho to mood chalta rahe
                        say(f"Mirror band: {error}")
                        mirror.clear()
                if mood_due:
                    last = now
                    report(None if face is None else recognizer.classify(frame, face))
            time.sleep(0.02)
    finally:
        camera.release()
    return 0


if __name__ == "__main__":
    sys.exit(main())
