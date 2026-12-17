import { spawn } from "node:child_process";
import { access, readFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const worker = fileURLToPath(new URL("./voice-worker.py", import.meta.url));

export function createVoiceService(base = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Programs", "Mentorize", "Voice")) {
  const python = base && join(base, "venv", "Scripts", "python.exe");
  const reference = base && join(base, "reference.wav");
  const manifest = base && join(base, "MOSS-TTS-Nano", "models", "MOSS-TTS-Nano-100M-ONNX", "browser_poc_manifest.json");
  const weights = base && join(base, "MOSS-TTS-Nano", "models", "MOSS-TTS-Nano-100M-ONNX", "moss_tts_global_shared.data");
  const codec = base && join(base, "MOSS-TTS-Nano", "models", "MOSS-Audio-Tokenizer-Nano-ONNX", "moss_audio_tokenizer_encode.data");
  let busy = false;

  return {
    async available() {
      if (!base) return false;
      try {
        await Promise.all([python, reference, manifest, weights, codec].map(path => access(path)));
        return true;
      } catch (error) {
        if (error.code === "ENOENT") return false;
        throw error;
      }
    },
    async synthesize(text, signal) {
      if (busy) {
        const error = new Error("The custom voice is already speaking. Please wait or stop it first.");
        error.status = 429;
        throw error;
      }
      if (!(await this.available())) {
        const error = new Error("The custom voice is not installed on this computer.");
        error.status = 503;
        throw error;
      }
      if (busy) {
        const error = new Error("The custom voice is already speaking. Please wait or stop it first.");
        error.status = 429;
        throw error;
      }
      busy = true;
      const output = join(base, `speech-${randomUUID()}.wav`);
      try {
        await new Promise((resolve, reject) => {
          if (signal.aborted) {
            reject(new Error("Voice generation was cancelled."));
            return;
          }
          const child = spawn(python, [worker, output], {
            cwd: base,
            stdio: ["pipe", "ignore", "pipe"],
            windowsHide: true
          });
          let timedOut = false;
          let startError = null;
          child.stderr.resume();
          child.stdin.on("error", () => {});
          const abort = () => child.kill();
          signal.addEventListener("abort", abort, { once: true });
          const timer = setTimeout(() => { timedOut = true; child.kill(); }, 600_000);
          child.on("error", error => { startError = error; });
          child.on("close", code => {
            clearTimeout(timer);
            signal.removeEventListener("abort", abort);
            if (signal.aborted) return reject(new Error("Voice generation was cancelled."));
            if (timedOut) return reject(new Error("The custom voice took too long. Try a shorter answer."));
            if (startError) {
              console.error("Could not start the custom voice worker:", startError.code);
              return reject(new Error("The custom voice could not start. Try again or choose a browser voice."));
            }
            if (code !== 0) {
              console.error("Custom voice worker failed with exit code", code);
              return reject(new Error("The custom voice could not generate audio. Try again or choose a browser voice."));
            }
            resolve();
          });
          child.stdin.end(JSON.stringify({ text }));
        });
        const audio = await readFile(output);
        if (!audio.length || audio.length > 50_000_000) throw new Error("The custom voice produced invalid or oversized audio.");
        return audio;
      } finally {
        busy = false;
        try {
          await unlink(output);
        } catch (error) {
          if (error.code !== "ENOENT") console.error("Could not remove temporary voice audio:", error.message);
        }
      }
    }
  };
}
