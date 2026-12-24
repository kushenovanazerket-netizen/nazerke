import { PageHeader } from "@/components/PageHeader";
import { CharacterCard } from "@/components/characters/CharacterCard";
import { AddCharacterButton } from "@/components/characters/AddCharacterButton";
import { fluxCost } from "@/lib/cast";
import { listCharacters, PORTRAIT_SIZE } from "@/lib/characters";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function CharactersPage() {
  const [characters, settings] = [await listCharacters(), await getSettings()];
  return (
    <>
      <PageHeader
        title="Персонажи"
        subtitle="Утвердите один образ для каждого героя: по нему рисуются все сцены во всех проектах"
        actions={<AddCharacterButton />}
      />
      <div className="grid gap-5 p-8 xl:grid-cols-2">
        {characters.map((c) => (
          <CharacterCard
            key={c.id}
            character={{ id: c.id, name: c.name, description: c.description, image: c.image, candidate: c.candidate }}
            price={fluxCost(settings.falModel, PORTRAIT_SIZE, PORTRAIT_SIZE)}
            hasKey={Boolean(process.env.FAL_KEY?.trim())}
          />
        ))}
      </div>
    </>
  );
}
