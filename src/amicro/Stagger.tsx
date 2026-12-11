import type { ReactNode } from "react";
import { motion, type Variants } from "framer-motion";

const container = (stagger: number, delay: number): Variants => ({
  hidden: {},
  visible: {
    transition: { staggerChildren: stagger, delayChildren: delay },
  },
});

const itemVariants = (
  axis: "y" | "x",
  distance: number,
  duration: number,
): Variants => {
  const transition = { duration, ease: [0.16, 1, 0.3, 1] as const };
  return axis === "y"
    ? {
        hidden: { opacity: 0, y: distance },
        visible: { opacity: 1, y: 0, transition },
      }
    : {
        hidden: { opacity: 0, x: distance },
        visible: { opacity: 1, x: 0, transition },
      };
};

interface StaggerProps {
  children: ReactNode;
  className?: string;
  /** 子项之间的间隔，秒 */
  stagger?: number;
  /** 整组的起始延迟，秒 */
  delay?: number;
}

/**
 * Amicro · Stagger
 *
 * 一个视口观察者带一组子项（对比每个子项各自 whileInView：
 * 观察者数量从 N 降到 1，滚动时不再逐个触发布局查询）。
 * 子项用 <StaggerItem>，不用再各自写 delay。
 */
export function Stagger({
  children,
  className = "",
  stagger = 0.06,
  delay = 0,
}: StaggerProps) {
  return (
    <motion.div
      variants={container(stagger, delay)}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-12%" }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = "",
  axis = "y",
  distance = 18,
  duration = 0.62,
}: {
  children: ReactNode;
  className?: string;
  axis?: "y" | "x";
  distance?: number;
  duration?: number;
}) {
  return (
    <motion.div
      variants={itemVariants(axis, distance, duration)}
      className={className}
    >
      {children}
    </motion.div>
  );
}
