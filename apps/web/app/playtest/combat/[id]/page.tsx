import { SavedCombat } from "../saved-combat";
export default async function CombatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SavedCombat id={id} />;
}
