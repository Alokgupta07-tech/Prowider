import { authorized } from "@/lib/auth";
import { Workspace } from "@/components/workspace";
import Tools from "./tools";
export default async function Page() {
  return (
    <Workspace allowed={await authorized()} tools>
      <Tools />
    </Workspace>
  );
}
