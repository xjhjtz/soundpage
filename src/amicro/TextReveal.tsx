import { motion } from "framer-motion";

interface TextRevealProps {
  text: string;
  duration?: number;
  staggerDelay?: number;
  className?: string;
  /** Start immediately rather than waiting for the viewport. */
  immediate?: boolean;
}

/**
 * Amicro · TextReveal — line-by-line masked slide-up.
 * Amicro · useStagger semantics: distance is measured from `first`.
 */
export function TextReveal({
  text,
  duration = 0.85,
  staggerDelay = 0.12,
  className = "",
  immediate = false,
}: TextRevealProps) {
  const lines = text.split("\n");

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: staggerDelay },
    },
  };

  const itemVariants = {
    hidden: { y: "110%" },
    visible: {
      y: 0,
      transition: { duration, ease: [0.16, 1, 0.3, 1] as const },
    },
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate={immediate ? "visible" : undefined}
      whileInView={immediate ? undefined : "visible"}
      viewport={{ once: true, margin: "-12%" }}
      className={`flex flex-col ${className}`}
    >
      {lines.map((line, index) => (
        <div key={index} className="overflow-hidden pb-[0.12em]">
          <motion.span variants={itemVariants} className="block">
            {line}
          </motion.span>
        </div>
      ))}
    </motion.div>
  );
}
