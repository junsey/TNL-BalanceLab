export function PendingPlaytestFeature({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <a className="pt-back" href="/playtest">
        ← Volver a Home
      </a>
      <h1>{title}</h1>
      <section className="pt-notice">{children}</section>
    </>
  );
}
