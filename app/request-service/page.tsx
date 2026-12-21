import { Header } from "@/components/brand";
import Form from "./form";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ service?: string }>;
}) {
  const n = Number((await searchParams).service);
  return (
    <>
      <Header />
      <main className="request">
        <div>
          <span className="eyebrow">New enquiry</span>
          <h1>What do you need?</h1>
          <p>Choose a service and tell us a little about your request.</p>
          <p className="hint">
            We’ll share these details with three matching providers. They can
            contact you directly on your mobile.
          </p>
        </div>
        <Form service={[1, 2, 3].includes(n) ? n : 0} />
      </main>
    </>
  );
}
