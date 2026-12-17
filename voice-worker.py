import json
import os
from pathlib import Path
import sys

base = Path(os.environ["LOCALAPPDATA"]) / "Programs" / "Mentorize" / "Voice"
dll_directory = os.add_dll_directory(str(base / "venv" / "Scripts"))
sys.path.insert(0, str(base / "MOSS-TTS-Nano"))

from onnx_tts_runtime import OnnxTtsRuntime

request = json.load(sys.stdin)
output = Path(sys.argv[1])
runtime = OnnxTtsRuntime(
    model_dir=base / "MOSS-TTS-Nano" / "models",
    thread_count=4,
    output_dir=base,
)
runtime.synthesize(
    text=request["text"],
    prompt_audio_path=base / "reference.wav",
    output_audio_path=output,
    enable_wetext=False,
    streaming=True,
)
