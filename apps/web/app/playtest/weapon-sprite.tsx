/** Small code-native pixel sprites, shared by shop and owned equipment. */
export function WeaponSprite({
  catalogId,
  size = 64,
  powered = catalogId === "diskos-on",
}: {
  catalogId: string;
  size?: number;
  powered?: boolean;
}) {
  const dark = "#08121b",
    metal = "#bfd3dd",
    light = "#f1f6ee",
    shade = "#607e91",
    wood = "#a66e42",
    leather = "#744238",
    gold = "#e0b369";
  const diskos = catalogId.startsWith("diskos-");
  const blade = (wide = false, long = false) => (
    <>
      <path
        fill={dark}
        d={
          long
            ? "M15 0h3v2h2v22h-8V2h3z"
            : wide
              ? "M15 2h3v2h2v17h-8V4h3z"
              : "M15 3h3v2h1v16h-6V5h2z"
        }
      />
      <path
        fill={metal}
        d={
          long
            ? "M15 3h3v19h-4V5h1z"
            : wide
              ? "M15 5h3v14h-4V7h1z"
              : "M15 6h2v13h-2z"
        }
      />
      <path stroke={light} d={long ? "M15 5v16" : "M15 8v10"} />
    </>
  );
  let art;
  switch (catalogId) {
    case "daga":
      art = (
        <>
          <path fill={dark} d="M16 4h2v2h1v13h-2v3h-3V9h1V6h1z" />
          <path fill={metal} d="M16 8h1v10h-1z" />
          <path fill={shade} d="M17 8h1v8h-1z" />
          <path fill={gold} d="M11 20h12v2H11z" />
          <path fill={leather} d="M15 22h4v6h-4z" />
          <path fill={dark} d="M14 28h6v2h-6z" />
        </>
      );
      break;
    case "espada-corta":
      art = (
        <>
          {blade()}
          <path fill={dark} d="M9 20h15v4h-5v7h-6v-7H9z" />
          <path fill={gold} d="M10 21h13v2H10z" />
          <path fill={leather} d="M15 23h3v6h-3z" />
          <path fill={gold} d="M14 29h5v2h-5z" />
        </>
      );
      break;
    case "espada-ancha":
      art = (
        <>
          {blade(true)}
          <path fill={dark} d="M8 20h17v4h-6v7h-6v-7H8z" />
          <path fill={gold} d="M9 21h15v2H9z" />
          <path fill={wood} d="M15 23h3v6h-3z" />
          <path fill={shade} d="M13 29h7v2h-7z" />
        </>
      );
      break;
    case "espadon":
      art = (
        <>
          {blade(true, true)}
          <path fill={dark} d="M7 22h19v4h-7v6h-6v-6H7z" />
          <path fill={shade} d="M8 23h17v2H8z" />
          <path fill={leather} d="M15 25h3v6h-3z" />
        </>
      );
      break;
    case "lanza":
      art = (
        <>
          <path fill={dark} d="M16 0h2v2h2v2h2v8h-3v20h-5V12h-3V5h2V3h2V1h1z" />
          <path fill={metal} d="M16 3h2v3h2v4h-6V6h2z" />
          <path fill={light} d="M16 5h1v5h-1z" />
          <path fill={wood} d="M16 12h2v20h-2z" />
          <path fill={gold} d="M14 11h6v3h-6z" />
        </>
      );
      break;
    case "hacha":
      art = (
        <>
          <path
            fill={dark}
            d="M14 4h5v28h-5zM5 5h8v2h8v2h5v5h-5v2h-9v3H5v-3H3V8h2z"
          />
          <path fill={wood} d="M15 6h3v25h-3z" />
          <path fill={shade} d="M6 7h6v2h9v5h-9v2H6zM21 10h3v3h-3z" />
          <path fill={metal} d="M5 9h3v6H5z" />
          <path fill={light} d="M5 9h1v6H5z" />
          <path fill={leather} d="M15 24h3v5h-3z" />
        </>
      );
      break;
    default:
      if (diskos) {
        const pixels = [];
        for (let y = 1; y <= 20; y++)
          for (let x = 7; x <= 26; x++) {
            const radius = (x - 16.5) ** 2 + (y - 10.5) ** 2;
            if (radius > 90) continue;
            const color =
              radius > 69
                ? powered
                  ? "#a5edff"
                  : dark
                : radius > 48
                  ? powered
                    ? "#358bff"
                    : light
                  : radius > 9
                    ? shade
                    : gold;
            pixels.push(
              <rect
                key={x + ":" + y}
                x={x}
                y={y}
                width={1}
                height={1}
                fill={color}
              />,
            );
          }
        art = (
          <>
            <path fill={dark} d="M14 10h6v22h-6z" />
            <path fill={wood} d="M16 12h2v19h-2z" />
            {pixels}
            <path fill={dark} d="M15 8h4v5h-4z" />
            <path fill={gold} d="M16 9h2v3h-2z" />
            <path fill={leather} d="M15 25h4v5h-4z" />
            <path fill={shade} d="M14 30h6v2h-6z" />
          </>
        );
      } else return null;
  }
  return (
    <svg
      className="pt-weapon-sprite"
      data-weapon={diskos ? "diskos" : catalogId}
      data-powered={powered}
      style={
        powered && diskos
          ? { filter: "drop-shadow(0 0 2px #238bff)" }
          : undefined
      }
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
