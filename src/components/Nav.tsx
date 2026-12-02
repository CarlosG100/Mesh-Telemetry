import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

const links = [
  { to: "/", label: "Home" },
  { to: "/overview", label: "Overview" },
  { to: "/architecture", label: "System" },
  { to: "/hardware", label: "Hardware" },
  { to: "/demo", label: "3D Demo" },
  { to: "/dashboard", label: "Telemetry" },
  { to: "/development", label: "Development" },
  { to: "/testing", label: "Testing" },
  { to: "/team", label: "Team" },
  { to: "/documentation", label: "Docs" },
  { to: "/presentation", label: "C-Day" },
];

export default function Nav() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-50 hidden h-8 items-center justify-between border-b border-[#243244] bg-[#080C12] px-8 font-mono text-[9px] uppercase tracking-[0.12em] text-[#94A3B8] lg:flex">
        <span>Kennesaw State University · Computer Science Senior Capstone</span>
        <span className="font-semibold tracking-[0.2em] text-[#F1F5F9]">C-DAY 2026 · TEAM RED</span>
        <span>Distributed Mesh Telemetry &amp; Node Handoff</span>
      </div>
      <nav
        className="fixed inset-x-0 top-0 z-50 border-b border-[#243244] bg-[#080C12]/95 backdrop-blur lg:top-8"
        aria-label="Primary navigation"
      >
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2"
            aria-label="Distributed Mesh Telemetry and Node Handoff home"
          >
            <span className="grid h-8 w-9 shrink-0 place-items-center rounded bg-[#60A5FA] font-mono text-[10px] font-bold text-[#080C12]">
              RED
            </span>
            <span className="max-w-[155px] text-[11px] font-semibold leading-tight text-[#F1F5F9] sm:max-w-none sm:text-xs">
              Distributed Mesh Telemetry
              <br className="hidden sm:block" /> &amp; Node Handoff
            </span>
          </Link>
          <div className="hidden flex-1 items-center justify-center xl:flex">
            {links.map(({ to, label }) => {
              const active = pathname === to;
              return (
                <Link
                  key={to}
                  to={to}
                  className={`relative whitespace-nowrap rounded px-2 py-2 text-[11px] font-medium transition-colors ${active ? "text-[#F1F5F9]" : "text-[#94A3B8] hover:text-[#F1F5F9]"}`}
                  aria-current={active ? "page" : undefined}
                >
                  {label}
                  {active && <span className="absolute inset-x-2 bottom-0 h-0.5 bg-[#60A5FA]" />}
                </Link>
              );
            })}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/demo"
              className="hidden rounded bg-[#60A5FA] px-3 py-2 text-xs font-semibold text-[#080C12] transition-colors hover:bg-[#93C5FD] sm:inline-flex"
            >
              Launch demo{" "}
              <span className="ml-1" aria-hidden="true">
                →
              </span>
            </Link>
            <button
              className="grid h-11 w-11 place-items-center rounded text-[#CBD5E1] hover:bg-[#141C26] xl:hidden"
              onClick={() => setOpen((value) => !value)}
              aria-label={open ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={open}
              aria-controls="mobile-menu"
            >
              {open ? <CloseIcon /> : <MenuIcon />}
            </button>
          </div>
        </div>
      </nav>

      {open && (
        <div
          id="mobile-menu"
          className="fixed inset-0 z-[60] bg-black/70 xl:hidden"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="absolute inset-y-0 right-0 flex w-[min(22rem,88vw)] flex-col border-l border-[#243244] bg-[#0F1720]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex h-16 items-center justify-between border-b border-[#243244] px-4">
              <span className="text-xs font-semibold text-[#F1F5F9]">C-Day 2026 · Team RED</span>
              <button
                ref={closeRef}
                className="grid h-11 w-11 place-items-center rounded text-[#CBD5E1] hover:bg-[#141C26]"
                onClick={() => setOpen(false)}
                aria-label="Close navigation menu"
              >
                <CloseIcon />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3" aria-label="Mobile navigation">
              {links.map(({ to, label }) => (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setOpen(false)}
                  className={`mb-1 flex min-h-11 items-center rounded px-3 text-sm font-medium ${pathname === to ? "bg-[#60A5FA]/10 text-[#F1F5F9]" : "text-[#94A3B8] hover:bg-[#141C26] hover:text-[#F1F5F9]"}`}
                  aria-current={pathname === to ? "page" : undefined}
                >
                  {label}
                </Link>
              ))}
              <Link
                to="/demo"
                onClick={() => setOpen(false)}
                className="mt-4 flex min-h-11 items-center justify-center rounded bg-[#60A5FA] px-3 text-sm font-semibold text-[#080C12]"
              >
                Launch interactive demo
              </Link>
            </nav>
            <p className="border-t border-[#243244] px-4 py-4 font-mono text-[10px] text-[#64748B]">
              Kennesaw State University
            </p>
          </div>
        </div>
      )}
    </>
  );
}

function MenuIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      aria-hidden="true"
    >
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}
