import { loadPlaces } from "@/lib/server/supabase";
import { RegistrationForm } from "@/components/RegistrationForm";
import { Intro, Unavailable } from "@/components/Intro";

export default async function Page() {
  const places = await loadPlaces();
  return (
    <>
      <Intro />
      {places && places.states.length > 0 ? <RegistrationForm places={places} /> : <Unavailable />}
    </>
  );
}
