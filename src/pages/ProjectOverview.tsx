import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import ProblemToProof from "../components/ProblemToProof";
import HowItWorks from "../components/HowItWorks";

export default function ProjectOverview({ navOffset }: { navOffset: string }) {
  return (
    <main className={`min-h-screen bg-[#080C12] text-[#F1F5F9] ${navOffset}`}>
      <header className="border-b border-[#243244] bg-[#0F1720] px-5 py-14 sm:px-8 lg:py-20">
        <div className="mx-auto max-w-[1440px]">
          <p className="eyebrow">Kennesaw State University · Team RED · C-Day 2026</p>
          <h1 className="mt-4 max-w-4xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
            Distributed Mesh Telemetry &amp; Node Handoff
          </h1>
          <p className="mt-5 max-w-3xl text-base leading-7 text-[#94A3B8]">
            A computer science senior capstone exploring a three-aircraft telemetry mesh with a gateway, relay, remote
            node, and ground station. The website simulator is an educational model, not an aircraft control system.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to="/demo" className="button-primary">
              Launch interactive demo <ArrowRight size={15} />
            </Link>
            <Link to="/architecture" className="button-secondary">
              Explore architecture
            </Link>
          </div>
        </div>
      </header>
      <section className="mx-auto grid max-w-[1440px] gap-px bg-[#243244] px-5 sm:px-8 md:grid-cols-3">
        {[
          ["D3 → D2 → D1 → GS", "Documented primary telemetry route"],
          ["D3 → D1 → GS", "Alternate path shown after relay loss when link available"],
          ["No route", "Gateway loss is a network partition, not a recovery"],
        ].map(([value, label]) => (
          <article key={value} className="bg-[#080C12] px-5 py-6">
            <p className="font-mono text-sm text-[#60A5FA]">{value}</p>
            <p className="mt-2 text-xs leading-5 text-[#94A3B8]">{label}</p>
          </article>
        ))}
      </section>
      <HowItWorks />
      <ProblemToProof />
      <section className="mx-auto grid max-w-[1440px] gap-8 px-5 py-14 sm:px-8 lg:grid-cols-2 lg:py-20">
        <div>
          <p className="eyebrow">System boundaries</p>
          <h2 className="mt-3 text-2xl font-semibold">Flight control and mesh transport are separate concerns.</h2>
        </div>
        <p className="text-sm leading-6 text-[#94A3B8]">
          The documented aircraft stack uses a MicroAir743v2 running PX4, MAVLink telemetry, an ESP32-S3 mesh node,
          SX1262 LoRa radios, and a ground station. The browser experience only simulates network behavior; it has no
          connection to physical aircraft.
        </p>
      </section>
    </main>
  );
}
