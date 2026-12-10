import type { CombatAction } from "../app/combat-view";
export const weaponControlLabels = {
  powerOn: "Encender",
  powerOff: "Apagar",
  extend: "Extender mango",
  retract: "Recoger mango",
};
const legacyActorName = (id: string) =>
  (
    ({
      vigia: "Vigía",
      acechador: "Acechador",
      "acechador-2": "Acechador II",
    }) as Record<string, string>
  )[id] ?? id;
const defenseNames = {
  none: "Sin defensa",
  dodge: "Esquivar",
  parry: "Parar",
  block: "Bloquear",
};
export const combatActionName = (
  action: CombatAction,
  name = legacyActorName,
) => {
  switch (action.kind) {
    case "creatureArea":
      return "Rodar · área";
    case "technology":
      return {
        activate: "Activar Bobina",
        deactivate: "Desactivar Bobina",
        projection: "Proyección ígnea",
        projectile: "Proyectil ígneo",
      }[action.mode];
    case "defend":
      return defenseNames[action.defense];
    case "opportunity":
      return action.accept
        ? "Atacar de oportunidad" +
            (action.profile
              ? action.profile === "contained"
                ? " · Contenido"
                : action.profile === "precise"
                  ? " · Preciso"
                  : " · Especial"
              : "")
        : "Dejar pasar";
    case "throwWeapon":
      return "Arrojar arma a " + name(action.target);
    case "pickUpWeapon":
      return action.destination === "stowed"
        ? "Recoger y guardar"
        : "Recoger en mano " +
            (action.destination === "right" ? "derecha" : "izquierda");
    case "creatureRecover":
      return "Recuperar fuerzas";
    case "equipHands":
      return "Equipar manos";
    case "swapWeapon":
      return "Cambiar arma";
    case "weaponControl":
      return weaponControlLabels[action.operation];
    case "attack":
      return "Atacar a " + name(action.target);
    case "prepareBreathe":
      return (
        (action.trigger === "incomingAttack"
          ? "Respirar ante el ataque de "
          : "Respirar ante la salida de ") + name(action.target)
      );
    case "sweep":
      return "Barrido";
    case "kick":
      return name(action.target);
    case "sneak":
      return "Escabullirse a " + action.zone;
    case "inject":
      return name(action.target);
    case "prepareReactive":
      return {
        incomingAttack: "Cuando un enemigo me ataca",
        enemyEnters: "Cuando un enemigo entra en mi zona",
        either: "Cualquiera de los dos desencadenantes",
      }[action.trigger];
    case "prepareAttack":
      return (
        (action.trigger === "incomingAttack"
          ? "Preparar contra ataque de "
          : "Preparar contra salida de ") + name(action.target)
      );
    case "stabilize":
      return "Estabilizar a " + name(action.target);
    case "move":
      return "Mover a " + action.zone;
    case "run":
      return "Correr a " + action.zone;
    default:
      return {
        end: "Terminar turno",
        breathe: "Respirar",
        standUp: "Levantarse",
        recover: "Tomar aliento",
        guard: "Adoptar Guardia",
        aim: "Apuntar",
        feint: "Amagar",
        flee: "Huir",
      }[action.kind];
  }
};
