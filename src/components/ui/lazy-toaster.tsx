"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { markToasterMounted, useToasterRequested } from "@/lib/toast";

const Toaster = dynamic(() => import("./sonner").then((m) => m.Toaster), { ssr: false });

function MountedSignal() {
  useEffect(() => {
    markToasterMounted();
  }, []);
  return null;
}

/** Mounts the toaster only after the first notification is requested. */
export function LazyToaster() {
  const requested = useToasterRequested();
  if (!requested) return null;
  return (
    <>
      <Toaster position="top-center" richColors closeButton />
      <MountedSignal />
    </>
  );
}
