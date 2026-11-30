import { PendingPlaytestFeature } from "../pending-feature";
export default function CreatePage() {
  return (
    <PendingPlaytestFeature title="Crear personaje">
      <p>
        El wizard básico se conecta en la etapa09. Mientras tanto, el creador
        técnico continúa disponible en Avanzado; sus registros anteriores se
        conservan separados de los personajes privados de Playtest.
      </p>
      <a className="pt-link-button" href="/advanced?mode=creation">
        Abrir creador avanzado
      </a>
    </PendingPlaytestFeature>
  );
}
