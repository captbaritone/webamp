"use client";

import { useEffect } from "react";
import { sendGAEvent } from "@next/third-parties/google";

type NavigatorWithGpu = Navigator & {
  gpu?: { requestAdapter(): Promise<unknown> };
};

// Measures how many visitors could run a WebGPU visualizer versus a WebGL 2
// one, once per session, a little after load (requesting an adapter can start
// the GPU process). The result is the event name, for example gpu_adapter_gl2
// or gpu_no_api_gl2, matching webamp.org's; no custom dimensions needed.
async function webgpuStatus(): Promise<string> {
  const gpu = (navigator as NavigatorWithGpu).gpu;
  if (!gpu) return "no_api";
  try {
    return (await gpu.requestAdapter()) ? "adapter" : "no_adapter";
  } catch {
    return "error";
  }
}

function hasWebGL2(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  // Release the context now rather than at garbage collection: browsers cap
  // how many can be live at once.
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return gl != null;
}

async function measure() {
  try {
    if (sessionStorage.getItem("gpu_check")) return;
  } catch {
    // Storage can be unavailable; measure anyway.
  }
  const webgpu = await webgpuStatus();
  sendGAEvent("event", `gpu_${webgpu}_${hasWebGL2() ? "gl2" : "nogl2"}`, {
    event_category: "GPU",
    non_interaction: true,
  });
  try {
    sessionStorage.setItem("gpu_check", "1");
  } catch {
    // Ignore.
  }
}

export default function GpuCheck() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      timer = setTimeout(measure, 2000);
    };
    if (document.readyState === "complete") {
      start();
    } else {
      window.addEventListener("load", start, { once: true });
    }
    return () => {
      window.removeEventListener("load", start);
      clearTimeout(timer);
    };
  }, []);
  return null;
}
