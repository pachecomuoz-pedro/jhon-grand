import type { Metadata } from "next";
import { TeamAdmin } from "@/features/admin/team/TeamAdmin";

export const metadata: Metadata = { title: "Equipo" };

export default function AdminTeamPage() {
  return <TeamAdmin />;
}
