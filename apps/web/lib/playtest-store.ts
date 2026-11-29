import { database } from "./records.ts";
import { developmentAccess } from "./session.ts";
import {
  emptyPlaytestProfile,
  playtestProfile,
  type PlaytestProfile,
} from "../../../packages/engine/src/playtest-profile.ts";

// Development is explicitly isolated from DATABASE_URL, including when one is set.
const localProfiles = new Map<string, PlaytestProfile>();
let localQueue: Promise<unknown> = Promise.resolve();
export async function transactPlaytest<T>(
  ownerId: string,
  operation: (profile: PlaytestProfile) => T,
): Promise<T> {
  if (developmentAccess()) {
    const job = localQueue.then(() => {
      const profile = playtestProfile.parse(
        localProfiles.get(ownerId) ?? emptyPlaytestProfile(ownerId),
      );
      const result = operation(profile);
      localProfiles.set(ownerId, playtestProfile.parse(profile));
      return structuredClone(result);
    });
    localQueue = job.catch(() => {});
    return job;
  }
  return (await database().begin(async (sql) => {
    const initial = emptyPlaytestProfile(ownerId);
    await sql`INSERT INTO playtest_profiles (id,revision,state) VALUES (${ownerId},1,${sql.json(initial)}) ON CONFLICT (id) DO NOTHING`;
    const rows =
      await sql`SELECT state FROM playtest_profiles WHERE id=${ownerId} FOR UPDATE`;
    const profile = playtestProfile.parse(rows[0]!.state);
    const result = operation(profile);
    const validated = playtestProfile.parse(profile);
    await sql`UPDATE playtest_profiles SET state=${sql.json(validated)}, revision=${validated.revision},updated_at=now() WHERE id=${ownerId}`;
    return result;
  })) as T;
}
