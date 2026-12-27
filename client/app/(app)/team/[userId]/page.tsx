import { TeamProfileView } from "@/components/team/TeamProfileView";

export default async function TeamProfilePage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const { userId } = await params;
  return <TeamProfileView userId={userId} />;
}
