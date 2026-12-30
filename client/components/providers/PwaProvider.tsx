"use client";

import { useEffect } from "react";
import { initPwa } from "@/lib/pwa";

export function PwaProvider() {
  useEffect(() => {
    initPwa();
  }, []);
  return null;
}
