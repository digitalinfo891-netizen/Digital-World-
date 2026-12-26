"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  function toggleTheme() {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }

  return (
    <button
      type="button"
      className="theme-toggle dw-theme-toggle"
      onClick={toggleTheme}
      disabled={!mounted}
      aria-label="Toggle light and dark mode"
      title="Toggle light and dark mode"
    >
      {!mounted ? (
        <Moon size={17} />
      ) : resolvedTheme === "dark" ? (
        <Sun size={17} />
      ) : (
        <Moon size={17} />
      )}
    </button>
  );
}