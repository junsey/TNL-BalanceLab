import { WeaponSprite } from "./weapon-sprite";
import type { PlaytestCatalogItem } from "../../../../packages/engine/src/playtest-equipment.ts";
/** Shared pixel palette and integer geometry, matching the existing weapon art. */
export function ItemSprite({
  item,
  size = 64,
}: {
  item: Pick<PlaytestCatalogItem, "kind" | "id">;
  size?: number;
}) {
  if (item.kind === "weapon")
    return <WeaponSprite catalogId={item.id} size={size} />;
  const dark = "#08121b",
    metal = "#bfd3dd",
    shade = "#607e91",
    light = "#f1f6ee",
    leather = "#744238",
    gold = "#e0b369",
    cyan = "#79ddd3";
  let art;
  if (item.kind === "armor") {
    const heavy = item.id === "avanzada" || item.id === "exoskeleton",
      medium = item.id === "media";
    art = (
      <>
        <path fill={dark} d="M9 3h5v3h4V3h5v3h5v10h-5v13H9V16H4V6h5z" />
        <path
          fill={heavy || medium ? shade : leather}
          d="M10 5h3v3h6V5h3v4h4v5h-5v13H11V14H6V9h4z"
        />
        <path fill={heavy ? metal : medium ? metal : gold} d="M12 9h8v11h-8z" />
        <path fill={shade} d="M15 9h2v11h-2z" />
        <path fill={gold} d="M10 22h12v2H10z" />
        <path fill={light} d="M12 10h2v6h-2z" />
        {heavy && (
          <>
            <path
              fill={metal}
              d="M5 7h6v6H5zM21 7h6v6h-6zM11 25h4v3h-4zM17 25h4v3h-4z"
            />
            <path fill={gold} d="M7 8h2v3H7zM23 8h2v3h-2z" />
          </>
        )}
      </>
    );
  } else if (item.kind === "shield") {
    const heavy = item.id === "shield-heavy";
    art = (
      <>
        <path
          fill={dark}
          d={
            heavy ? "M7 2h18v21l-9 8-9-8z" : "M10 3h12v3h5v17h-5v5H10v-5H5V6h5z"
          }
        />
        <path
          fill={metal}
          d={
            heavy ? "M9 4h14v18l-7 6-7-6z" : "M11 5h10v3h4v13h-5v5h-8v-5H7V8h4z"
          }
        />
        <path
          fill={shade}
          d={heavy ? "M16 5h6v16l-6 6z" : "M16 7h4v3h3v10h-5v4h-2z"}
        />
        <path fill={gold} d="M14 7h4v15h-4zM9 13h14v4H9z" />
        <path fill={light} d="M10 7h2v5h-2z" />
      </>
    );
  } else if (item.kind === "consumable") {
    const fluid = item.id === "medical-injection" ? "#f58d85" : cyan;
    art = (
      <>
        <path fill={dark} d="M10 1h12v5h-3v3h4v16h-5v6h-4v-6H9V9h4V6h-3z" />
        <path fill={metal} d="M11 2h10v2H11zM14 4h4v6h-4zM11 11h10v12H11z" />
        <path fill={fluid} d="M12 15h8v7h-8z" />
        <path fill={light} d="M12 12h2v8h-2z" />
        <path fill={shade} d="M18 12h2v2h-2zM18 17h2v2h-2zM15 25h2v6h-2z" />
        <path fill={gold} d="M10 23h12v2H10z" />
      </>
    );
  } else if (item.kind === "device" || item.kind === "accessory") {
    art = (
      <>
        <path fill={dark} d="M8 5h16v22H8zM5 10h3v12H5zM24 10h3v12h-3z" />
        <path fill={shade} d="M10 7h12v18H10z" />
        <path fill={gold} d="M11 9h10v2H11zM11 21h10v2H11z" />
        {item.id === "dragon-breath" ? (
          <path fill="#f69a55" d="M15 10l5 5-2 7h-5l-2-5 4-7z" />
        ) : item.kind === "accessory" ? (
          <path fill={cyan} d="M12 12h8v7l-4 3-4-3z" />
        ) : (
          <path fill="#7ec8ff" d="M12 12h8v2h-8zM12 16h8v2h-8zM12 20h8v2h-8z" />
        )}
      </>
    );
  } else return null;
  return (
    <svg
      className="pt-item-sprite"
      data-item-sprite={item.id}
      data-item-kind={item.kind}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {art}
    </svg>
  );
}
