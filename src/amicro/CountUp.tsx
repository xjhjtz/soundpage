import { useEffect } from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "framer-motion";

interface CountUpProps {
  value: number;
  className?: string;
  /** 弹簧刚度：越大越快 */
  stiffness?: number;
  damping?: number;
}

/**
 * Amicro · CountUp
 *
 * 数字弹到目标值。走 motion value + useTransform，
 * 只有文本节点在变，不触发 React 重渲染。
 */
export function CountUp({
  value,
  className = "",
  stiffness = 110,
  damping = 24,
}: CountUpProps) {
  const reduced = useReducedMotion();
  const spring = useSpring(reduced ? value : 0, {
    stiffness,
    damping,
    restDelta: 0.4,
  });
  const text = useTransform(spring, (v) => Math.round(v).toLocaleString());

  useEffect(() => {
    if (reduced) spring.jump(value);
    else spring.set(value);
  }, [value, spring, reduced]);

  return <motion.span className={className}>{text}</motion.span>;
}
