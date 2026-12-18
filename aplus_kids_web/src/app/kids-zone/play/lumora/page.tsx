import LumoraGameStage from "@/components/kids-zone/LumoraGameStage";
import { KIDS_ZONE_GAMES } from "@/components/kids-zone/gamesData";

export default function PlayLumoraPage() {
  return <LumoraGameStage game={KIDS_ZONE_GAMES[0]} />;
}
