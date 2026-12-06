import { AnimatePresence, motion } from "framer-motion";

/** Animates a single character with a vertical flip transition when it changes. */
export function FlipDigit({ char }: { char: string }) {
  return (
    <span className="relative inline-flex h-[1.25em] w-[1.05em] overflow-hidden justify-center items-center">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={char}
          initial={{ y: "70%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "-70%", opacity: 0 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          className="absolute"
        >
          {char}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
