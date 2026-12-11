import { motion } from "framer-motion";
import { hashBars } from "../lib/utils";

interface WaveformProps {
  seed: string;
  bars?: number;
  className?: string;
  active?: boolean;
  progress?: number;
}

export function Waveform({
  seed,
  bars = 18,
  className = "",
  active = false,
  progress,
}: WaveformProps) {
  const heights = hashBars(seed, bars);
  return (
    <span className={`sp-waveform ${active ? "is-active" : ""} ${className}`} aria-hidden>
      {heights.map((height, index) => {
        const passed = progress !== undefined && index / bars <= progress;
        return (
          <motion.i
            key={index}
            initial={false}
            animate={{ height: `${height}%` }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className={passed ? "is-passed" : ""}
          />
        );
      })}
    </span>
  );
}
