"use client";

import { useEffect } from "react";
import { sendGAEvent } from "@next/third-parties/google";

// Measures how many visitors could run a WebGPU visualizer versus a WebGL 2
// one, once per session, a little after load (requesting an adapter can start
// the GPU process). The result is the event name, for example gpu_adapter_gl2
// or gpu_no_api_gl2, matching webamp.org's; no custom dimensions needed.
async function webgpuStatus(): Promise<string> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (!gpu) return "no_api";
  try {
    return (await gpu.requestAdapter()) ? "adapter" : "no_adapter";
  } catch {
    return "error";
  }
}

export default function GpuCheck() {
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        if (sessionStorage.getItem("gpu_check")) return;
        sessionStorage.setItem("gpu_check", "1");
      } catch {
        // Storage can be unavailable; measure anyway.
      }
      const webgpu = await webgpuStatus();
      const gl2 = !!document.createElement("canvas").getContext("webgl2");
      sendGAEvent("event", `gpu_${webgpu}_${gl2 ? "gl2" : "nogl2"}`, {
        event_category: "GPU",
      });
    }, 2000);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
