"use client";
import { motion } from "motion/react";

/**
 * Die-cut vinyl football sticker accent. Sits gently tilted like a real peel-and-stick decal,
 * with a playful spring wiggle on hover. Always decorative (aria-hidden).
 */
export function Sticker({
  src,
  size = 72,
  rotate = -8,
  delay = 0.2,
  className = "",
}: {
  src: string;
  size?: number;
  rotate?: number;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.img
      src={src}
      alt=""
      aria-hidden
      draggable={false}
      width={size}
      height={size}
      initial={{ opacity: 0, scale: 0.72, rotate: rotate - 8 }}
      whileInView={{ opacity: 1, scale: 1, rotate }}
      viewport={{ once: true, amount: 0.1 }}
      whileHover={{ scale: 1.12, rotate: rotate + (rotate >= 0 ? 7 : -7) }}
      transition={{ type: "spring", stiffness: 260, damping: 18, delay }}
      style={{ width: size, height: "auto" }}
      className={`select-none drop-shadow-[0_12px_20px_rgba(0,0,0,0.82)] ${className}`}
    />
  );
}
