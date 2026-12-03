import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Renders a page module's toolbar into the shell sub-menu under the address
 * bar. Standalone renders (tests, Storybook-style use) keep the toolbar inline.
 */
export default function PageTools({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null | undefined>(() => document.getElementById("pageToolsHost"));
  useEffect(() => {
    setHost(document.getElementById("pageToolsHost"));
  }, []);
  if (!host) return <>{children}</>;
  return createPortal(children, host);
}
