import { authorized } from "@/lib/auth";
import { Workspace } from "@/components/workspace";
import Dashboard from "./dashboard";
export default async function Page() {
  return (
    <Workspace allowed={await authorized()}>
      <Dashboard />
    </Workspace>
  );
}
