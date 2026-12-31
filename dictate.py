"""Turns speech into text on this computer. Nothing is uploaded.
The window starts it once, then sends one file path per line (raw 16 kHz mono float32); it answers one JSON line each and deletes the recording."""
import json, os, sys
sys.stdin.reconfigure(encoding="utf-8"); sys.stdout.reconfigure(encoding="utf-8")
import numpy as np
from faster_whisper import WhisperModel

model = WhisperModel("base.en", device="cpu", compute_type="int8", cpu_threads=6, local_files_only=True)
print(json.dumps({"ready": True}), flush=True)
for line in sys.stdin:
    path = line.strip()
    if not path: continue
    try:
        audio = np.fromfile(path, dtype=np.float32)
        parts, _ = model.transcribe(audio, language="en", beam_size=3, vad_filter=True,
                                    initial_prompt="Enma, LinkedIn, YouTube, Claude.")
        print(json.dumps({"text": " ".join(p.text.strip() for p in parts)}), flush=True)
    except Exception as e:
        print(json.dumps({"error": str(e)[:200]}), flush=True)
    finally:
        try:
            if os.path.basename(path).startswith("enma-voice-"): os.remove(path)
        except OSError: pass
