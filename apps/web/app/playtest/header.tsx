"use client";
import { useState } from "react";
export function PlaytestHeader({
  alias,
  homeHref = "/playtest",
}: {
  alias: string;
  homeHref?: string;
}) {
  const [error, setError] = useState("");
  async function logout() {
    try {
      const r = await fetch("/api/session", { method: "DELETE" });
      if (!r.ok) throw new Error();
      window.location.assign("/login");
    } catch {
      setError("No se pudo cerrar la sesión. Reintentá.");
    }
  }
  return (
    <>
      <header className="pt-top">
        <a href={homeHref} className="pt-brand">
          THE NIGHT LAND RPG <span>PLAYTEST</span>
        </a>
        <nav aria-label="Cuenta y herramientas">
          <a href="/advanced">Avanzado</a>
          <span>{alias}</span>
          <button onClick={() => void logout()}>Salir</button>
        </nav>
      </header>
      {error && (
        <p role="alert" className="pt-error">
          {error}
        </p>
      )}
    </>
  );
}
